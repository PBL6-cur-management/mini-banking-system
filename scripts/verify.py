"""Repeatable, real-gateway acceptance checks. Python 3 standard library only.

Run: python scripts/verify.py [--faults] [--performance]
Requires the local Compose stack. Each run creates its own customers, accounts,
and bills; seed bills are never consumed. Financial records remain as an audit
trail. --faults briefly stops services and always starts them again in finally.
--performance creates 1,000 real transfers and tests the resulting PDF export.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
import json
import math
import time
import urllib.parse
import uuid

from banklib import api, compose, mq, ok, rows, sql
from reconcile import reconcile


def check(condition, detail):
    if not condition:
        raise AssertionError(detail)


def poll(function, timeout=120, interval=2, description='condition'):
    deadline = time.monotonic() + timeout
    last = None
    while time.monotonic() < deadline:
        last = function()
        if last:
            return last
        time.sleep(min(interval, max(0, deadline - time.monotonic())))
    raise AssertionError(f'Timed out after {timeout}s waiting for {description}; last={last!r}')


def healthy(services=None, timeout=120):
    wanted = set(services or ['postgres', 'rabbitmq', 'identity-service', 'account-service',
                             'transaction-service', 'payment-service', 'report-service', 'api-gateway', 'web'])
    def ready():
        output = compose('ps', '--format', 'json')
        parsed = json.loads(output) if output.lstrip().startswith('[') else [json.loads(line) for line in output.splitlines() if line.strip()]
        found = {record['Service']: record for record in parsed}
        return all(service in found and found[service]['State'] == 'running'
                   and found[service].get('Health', '') in ('healthy', '') for service in wanted)
    poll(ready, timeout=timeout, interval=2, description='healthy Compose services')


def parallel(function, values, workers=20):
    with ThreadPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(function, values))


def login(email, password):
    deadline = time.monotonic() + 70
    while True:
        status, body, _ = api('POST', '/auth/login', {'email': email, 'password': password})
        if status != 429:
            check(status == 200 and body.get('accessToken'), ('login', status, body))
            return body['accessToken']
        check(time.monotonic() < deadline, 'Login remained rate limited for more than 70 seconds')
        time.sleep(5)


class Acceptance:
    def __init__(self):
        self.run = uuid.uuid4().hex[:10]
        self.trace = 'verify-' + self.run
        self.password = 'Acceptance@123'
        self.timings = []
        self.expected_deposits = 0
        self.expected_bills = 0
        self.expected_out = 0
        self.expected_received = 0
        self.expected_withdrawals = 0
        self.stopped = set()
        self.date = datetime.now(timezone(timedelta(hours=7))).date().isoformat()
        self.month = self.date[:7]
        self.first = self.month + '-01'

    def passed(self, message):
        print('PASS ' + message, flush=True)

    def setup(self):
        healthy()
        users = []
        for i in range(2):
            email = f'verify-{self.run}-{i}@example.test'
            user = ok('POST', '/auth/register', {'email': email, 'password': self.password,
                      'fullName': f'Kiểm thử {self.run} {i}', 'phone': f'09{int(self.run[:6], 16) % 10000000:07d}{i}'})
            users.append((user, login(email, self.password)))
        self.user, self.a = users[0]
        self.other, self.b = users[1]
        self.staff = login('staff@minibank.local', 'Staff@123')
        self.source = ok('POST', '/accounts', token=self.a)
        self.own_dest = ok('POST', '/accounts', token=self.a)
        self.dest = ok('POST', '/accounts', token=self.b)
        self.passed('fresh customers, login, and accounts')

    def cash_and_transfers(self):
        deposit = {'accountNumber': self.source['accountNumber'], 'amount': 1_000_000, 'note': self.trace}
        key = 'deposit-' + self.run
        results = parallel(lambda _: api('POST', '/accounts/deposits', deposit, self.staff, key), range(5), 5)
        check(all(status in (200, 201) for status, _, _ in results), ('deposit responses', results))
        check(len({body['id'] for _, body, _ in results}) == 1, 'Deposit idempotency produced multiple cash operations')
        check(sum(status == 201 for status, _, _ in results) == 1, 'Deposit must be created once')
        check(all(headers.get('Idempotent-Replayed') == 'true' for status, _, headers in results if status == 200), 'Missing cash replay header')
        self.expected_deposits += deposit['amount']
        check(ok('GET', '/accounts/' + self.source['id'], token=self.a)['balance'] == 1_000_000, 'Deposit applied multiple times')

        request = {'fromAccountId': self.source['id'], 'toAccountNumber': self.dest['accountNumber'], 'amount': 100_000}
        results = parallel(lambda i: api('POST', '/transactions/transfers', request, self.a, f'parallel-{self.run}-{i}'), range(20))
        check(all(status == 201 for status, _, _ in results), ('concurrent transfer HTTP', results))
        transactions = [body for _, body, _ in results]
        completed = [body for body in transactions if body['status'] == 'COMPLETED']
        failed = [body for body in transactions if body['status'] == 'FAILED']
        check(len(completed) == len(failed) == 10, ('20 transfers: successes, failures', len(completed), len(failed)))
        check(all(body['failureReason'] == 'INSUFFICIENT_FUNDS' for body in failed), ('transfer failure reasons', failed))
        check(ok('GET', '/accounts/' + self.source['id'], token=self.a)['availableBalance'] == 0, 'Source did not drain exactly')
        check(ok('GET', '/accounts/' + self.dest['id'], token=self.b)['balance'] == 1_000_000, 'Recipient not credited exactly')
        self.expected_out += 1_000_000
        self.expected_received += 1_000_000
        first_index = transactions.index(completed[0])
        status, replay, headers = api('POST', '/transactions/transfers', request, self.a, f'parallel-{self.run}-{first_index}')
        check(status == 200 and replay['id'] == completed[0]['id'] and headers.get('Idempotent-Replayed') == 'true', 'Transfer replay failed')
        status, conflict, _ = api('POST', '/transactions/transfers', {**request, 'amount': 200_000}, self.a, f'parallel-{self.run}-{first_index}')
        check(status == 409 and conflict['code'] == 'IDEMPOTENCY_CONFLICT', ('transfer conflict', status, conflict))
        self.completed_id = completed[0]['id']
        self.passed('five duplicate deposits; 20 concurrent transfers give exactly 10 successes and 10 insufficient funds; replay/conflict')

    def security(self):
        for path in ['/accounts/' + self.source['id'], '/accounts/' + self.source['id'] + '/entries']:
            status, body, _ = api('GET', path, token=self.b)
            check(status == 404 and body['code'] == 'ACCOUNT_NOT_FOUND', ('account ownership', status, body))
        check(api('GET', '/transactions/' + self.completed_id, token=self.b)[0] == 404, 'Transaction ownership was bypassed')
        spoof = {'X-User-Id': self.user['id'], 'X-User-Role': 'STAFF', 'X-User-Name': 'Admin'}
        check(api('GET', '/accounts/' + self.source['id'], token=self.b, headers=spoof)[0] == 404, 'Gateway accepted spoofed owner headers')
        check(api('POST', '/accounts/deposits', {'accountNumber': self.source['accountNumber'], 'amount': 1000}, self.b,
                  'spoof-' + self.run, spoof)[0] == 403, 'Gateway accepted spoofed staff role')
        check(api('GET', '/accounts', headers=spoof)[0] == 401, 'Headers bypassed JWT authentication')
        before = ok('GET', '/accounts/' + self.dest['id'], token=self.b)
        stolen = ok('POST', '/transactions/transfers', {'fromAccountId': self.dest['id'],
                    'toAccountNumber': self.own_dest['accountNumber'], 'amount': 1000}, self.a, 'ownership-' + self.run)
        check(stolen['status'] == 'FAILED' and stolen['failureReason'] == 'ACCOUNT_NOT_FOUND', ('forged source account', stolen))
        after = ok('GET', '/accounts/' + self.dest['id'], token=self.b)
        check(after['balance'] == before['balance'] and after['availableBalance'] == before['availableBalance'], 'Forged source account moved money')
        for path in ['/internal/payments', '/internal/holds', '/accounts/../internal/holds', '/transactions/../internal/payments']:
            check(api('POST', path, {}, self.a)[0] in (400, 404), ('Internal route exposed', path))
        self.passed('ownership and forged-source rejection, JWT enforcement, header spoofing and internal route isolation')

    def fund(self, amount=5_000_000):
        ok('POST', '/accounts/deposits', {'accountNumber': self.source['accountNumber'], 'amount': amount}, self.staff, str(uuid.uuid4()))
        self.expected_deposits += amount

    def internal_races(self):
        # Both requests begin in the same process, avoiding Docker-exec startup
        # skew. Public cash/close actions still go through the API Gateway.
        node = """const requests=JSON.parse(process.argv[1]);
          Promise.all(requests.map(async request=>{
            const response=await fetch(request.url,{method:'POST',headers:{'Content-Type':'application/json',...request.headers},
              body:request.body===null?undefined:JSON.stringify(request.body)});
            return {status:response.status,body:await response.json()};
          })).then(value=>console.log(JSON.stringify(value))).catch(error=>{console.error(error);process.exitCode=1;});"""
        def race(hold, path, body, token, key=None):
            public_headers = {'Authorization': 'Bearer ' + token}
            if key:
                public_headers['Idempotency-Key'] = key
            requests = [
                {'url': 'http://localhost:3002/internal/holds', 'body': hold, 'headers': {}},
                {'url': 'http://api-gateway:3000/api' + path, 'body': body, 'headers': public_headers},
            ]
            return json.loads(compose('exec', '-T', 'account-service', 'node', '-e', node, json.dumps(requests)))
        release_node = """fetch('http://localhost:3002/internal/holds/'+process.argv[1]+'/release',{method:'POST'})
          .then(async response=>{const body=await response.json();if(response.status!==200||body.status!=='RELEASED')throw Error(JSON.stringify(body));})
          .catch(error=>{console.error(error);process.exitCode=1;});"""
        for i in range(3):
            account = ok('GET', '/accounts/' + self.own_dest['id'], token=self.a)
            amount = 30_000
            if account['balance']:
                # Reuse released balances on later iterations; each race still
                # competes for the account's entire available balance.
                amount = account['balance']
            else:
                ok('POST', '/accounts/deposits', {'accountNumber': self.own_dest['accountNumber'], 'amount': amount},
                   self.staff, str(uuid.uuid4()))
                self.expected_deposits += amount
            transaction = str(uuid.uuid4())
            hold = {'transactionId': transaction, 'accountId': self.own_dest['id'], 'ownerId': self.user['id'],
                    'amount': amount, 'description': 'Acceptance race'}
            try:
                reserved, withdrawn = race(hold, '/accounts/withdrawals', {'accountNumber': self.own_dest['accountNumber'],
                                          'amount': amount}, self.staff, str(uuid.uuid4()))
                check((reserved['status'] in (200, 201)) != (withdrawn['status'] == 201), ('hold/withdraw must have one winner', reserved, withdrawn))
                loser = withdrawn if reserved['status'] in (200, 201) else reserved
                check(loser['status'] == 422 and loser['body']['code'] == 'INSUFFICIENT_FUNDS', ('hold/withdraw loser', loser))
                if withdrawn['status'] == 201:
                    self.expected_withdrawals += amount
                current = ok('GET', '/accounts/' + self.own_dest['id'], token=self.a)
                check(current['availableBalance'] == 0 and current['balance'] >= 0, ('hold/withdraw invariant', current))
            finally:
                compose('exec', '-T', 'account-service', 'node', '-e', release_node, transaction)
            current = ok('GET', '/accounts/' + self.own_dest['id'], token=self.a)
            check(current['balance'] == current['availableBalance'] and not current['activeHolds'], 'Race hold did not release')

        empty = ok('POST', '/accounts', token=self.a)
        transaction = str(uuid.uuid4())
        try:
            reserved, closed = race({'transactionId': transaction, 'accountId': empty['id'], 'ownerId': self.user['id'],
                                    'amount': 1000, 'description': 'Close race'}, '/accounts/' + empty['id'] + '/close', None, self.a)
            check(closed['status'] == 200 and closed['body']['status'] == 'CLOSED', ('close empty account race', closed))
            check(reserved['status'] == 422 and reserved['body']['code'] in ('INSUFFICIENT_FUNDS', 'ACCOUNT_CLOSED'), ('hold versus close', reserved))
            current = ok('GET', '/accounts/' + empty['id'], token=self.a)
            check(current['status'] == 'CLOSED' and not current['activeHolds'] and current['balance'] == 0, 'Closed account has active hold/balance')
        finally:
            compose('exec', '-T', 'account-service', 'node', '-e', release_node, transaction)
        self.passed('NFR-13 hold versus withdrawal and close versus hold races preserve balances and closed-account invariants')

    def fixture(self, label, customer=None, amount=20_000):
        bill = 'T' + self.run + label
        customer = customer or ('C' + self.run + label)
        check(len(bill) <= 20 and len(customer) <= 20, 'Fixture code length')
        sql('payment_db', f"INSERT INTO bills(biller_code,bill_code,customer_code,customer_name,period,amount) VALUES ('EVN','{bill}','{customer}','Verification fixture','{self.month}',{amount})")
        return {'billerCode': 'EVN', 'billCode': bill, 'customerCode': customer, 'amount': amount}

    def payment(self, fixture, key=None, headers=None):
        return api('POST', '/transactions/bill-payments', {'fromAccountId': self.source['id'],
                   **{field: fixture[field] for field in ['billerCode', 'billCode', 'amount']}}, self.a,
                   key or str(uuid.uuid4()), headers)

    def final(self, txn, timeout=120):
        def finished():
            value = ok('GET', '/transactions/' + txn['id'], token=self.a)
            return value if value['status'] in ('COMPLETED', 'FAILED') else None
        return poll(finished, timeout=timeout, interval=2, description='terminal transaction ' + txn['id'])

    def bills(self):
        self.fund()
        normal = self.fixture('OK')
        self.normal = normal
        status, txn, headers = self.payment(normal, headers={'X-Request-Id': self.trace})
        check(status == 201 and txn['status'] == 'COMPLETED', ('normal bill', status, txn))
        check(headers.get('X-Request-Id') == self.trace, 'Request ID not returned')
        self.trace_transaction = txn['id']
        self.expected_bills += normal['amount']
        failed = self.fixture('F', 'FAIL' + self.run)
        for fixture, reason in [(failed, 'PAYMENT_DECLINED'),
                                ({**self.fixture('M'), 'amount': 30_000}, 'AMOUNT_MISMATCH'),
                                ({**normal, 'billCode': 'MISSING' + self.run}, 'BILL_NOT_FOUND')]:
            before = ok('GET', '/accounts/' + self.source['id'], token=self.a)
            status, txn, _ = self.payment(fixture)
            check(status == 201 and txn['status'] == 'FAILED' and txn['failureReason'] == reason, ('bill failure', reason, status, txn))
            after = ok('GET', '/accounts/' + self.source['id'], token=self.a)
            check(after['balance'] == before['balance'] and after['availableBalance'] == before['availableBalance'], ('Compensation failed', reason))
        duplicate = self.fixture('D')
        results = parallel(lambda _: self.payment(duplicate), range(2), 2)
        finals = [self.final(txn) for _, txn, _ in results]
        check(sorted(txn['status'] for txn in finals) == ['COMPLETED', 'FAILED'], ('duplicate bill statuses', finals))
        check(next(txn for txn in finals if txn['status'] == 'FAILED')['failureReason'] == 'BILL_ALREADY_PAID', 'Duplicate bill wrong reason')
        self.expected_bills += duplicate['amount']
        slow = self.fixture('S', 'SLOW' + self.run)
        started = time.monotonic()
        status, txn, _ = self.payment(slow)
        check(status == 202 and txn['status'] not in ('COMPLETED', 'FAILED'), ('slow did not return pending', status, txn))
        final = self.final(txn, timeout=max(1, 120 - (time.monotonic() - started)))
        check(time.monotonic() - started < 120, 'Slow payment recovery exceeded two minutes')
        check(final['status'] == 'COMPLETED' or final['failureReason'] == 'TIMEOUT_CANCELLED', ('slow final', final))
        if final['status'] == 'COMPLETED':
            self.expected_bills += slow['amount']
        check(not ok('GET', '/accounts/' + self.source['id'], token=self.a)['activeHolds'], 'Slow recovery left an active hold')
        self.passed('normal/FAIL/missing/mismatch payments, duplicate-bill race, compensation, and SLOW recovery under 120s')

    def saved_bills(self):
        create = {'billerCode': 'EVN', 'customerCode': self.normal['customerCode'], 'nickname': 'Điện kiểm thử'}
        saved = ok('POST', '/saved-bills', create, self.a)
        check(saved['unpaidCount'] == 0 and saved['customerName'] == 'Verification fixture', ('saved metadata', saved))
        check(api('POST', '/saved-bills', create, self.a)[0] == 409, 'Saved duplicate accepted')
        check(api('DELETE', '/saved-bills/' + saved['id'], token=self.b)[0] == 404, 'Saved ownership bypassed')
        check(api('DELETE', '/saved-bills/' + saved['id'], token=self.a)[0] == 204, 'Saved delete failed')
        fixtures = [self.fixture('L' + str(i)) for i in range(12)]
        results = parallel(lambda fixture: api('POST', '/saved-bills', {'billerCode': 'EVN',
                           'customerCode': fixture['customerCode'], 'nickname': 'Saved ' + fixture['customerCode']}, self.a), fixtures)
        check(sum(status == 201 for status, _, _ in results) == 10, ('concurrent saved create', results))
        check(sum(status == 422 and body['code'] == 'LIMIT_EXCEEDED' for status, body, _ in results) == 2, 'Saved limit did not reject exactly two additions')
        saved_list = ok('GET', '/saved-bills', token=self.a)
        check(len(saved_list) == 10 and all(item['unpaidCount'] == 1 for item in saved_list), 'Saved count/unpaid count incorrect')
        for item in saved_list:
            check(api('DELETE', '/saved-bills/' + item['id'], token=self.a)[0] == 204, 'Saved cleanup failed')
        self.passed('saved bill CRUD, duplicate detection, ownership, unpaid counts, and concurrent max-ten enforcement')

    def transfer(self, amount=1000, own=False):
        target = self.own_dest if own else self.dest
        start = time.monotonic()
        result = ok('POST', '/transactions/transfers', {'fromAccountId': self.source['id'],
                    'toAccountNumber': target['accountNumber'], 'amount': amount}, self.a, str(uuid.uuid4()))
        self.timings.append(time.monotonic() - start)
        check(result['status'] == 'COMPLETED', ('transfer', result))
        if not own:
            self.expected_out += amount
            self.expected_received += amount
        return result

    def reports(self):
        self.transfer(10_000, own=True)
        def projected():
            count = int(sql('transaction_db', f"SELECT count(*) FROM transactions WHERE user_id='{self.user['id']}' AND status IN ('COMPLETED','FAILED')"))
            actual = int(sql('report_db', f"SELECT count(*) FROM activity_records WHERE user_id='{self.user['id']}' AND kind IN ('TRANSFER','BILL_PAYMENT')"))
            return count == actual
        poll(projected, timeout=30, interval=1, description='report projection catch-up')
        monthly = ok('GET', '/reports/monthly?month=' + self.month, token=self.a)
        check(monthly['totalIn'] == self.expected_deposits, ('monthly deposits/self-transfer exclusion', monthly))
        check(monthly['totalOut'] == self.expected_out + self.expected_bills + self.expected_withdrawals, ('monthly outgoing/self-transfer exclusion', monthly))
        received = ok('GET', '/reports/monthly?month=' + self.month, token=self.b)
        check(received['totalIn'] == self.expected_received and received['totalOut'] == 0, ('received transfer report', received))
        own = ok('GET', '/reports/monthly?month=' + self.month + '&accountId=' + self.own_dest['id'], token=self.a)
        check(own['inBreakdown']['transferIn'] >= 10_000, ('own destination account report', own))
        query = urllib.parse.urlencode({'accountId': self.source['id'], 'from': self.first, 'to': self.date})
        for format, signature in [('csv', b'\xef\xbb\xbf'), ('pdf', b'%PDF-')]:
            status, body, headers = api('GET', '/reports/transactions/export?' + query + '&format=' + format, token=self.a)
            check(status == 200 and isinstance(body, bytes) and body.startswith(signature), ('export signature', format, status, body[:100] if isinstance(body, bytes) else body))
            check('attachment' in headers.get('Content-Disposition', '') and headers.get('X-Data-As-Of'), ('export headers', format))
        report = ok('GET', '/reports/transactions/export?' + query + '&format=json', token=self.a)
        check(report['accountNumber'] == self.source['accountNumber'] and report['ownerName'] == self.user['fullName'], ('export metadata', report))
        check(api('GET', '/reports/transactions/export?' + query, token=self.b)[0] == 404, 'Report export ownership bypassed')
        self.passed('monthly received/self-transfer accounting, export ownership, CSV UTF-8 BOM and PDF signature')

    def tracing(self):
        logs = compose('logs', '--no-color', '--no-log-prefix', '--since', '20m', 'api-gateway', 'transaction-service', 'account-service', 'payment-service')
        records = []
        for line in logs.splitlines():
            try:
                record = json.loads(line)
            except json.JSONDecodeError:
                continue
            if isinstance(record.get('message'), dict):
                record = {**record, **record['message']}
            if record.get('requestId') == self.trace:
                records.append(record)
        services = {record.get('service') for record in records}
        for service in ['gateway', 'transaction', 'account', 'payment']:
            check(any(service in str(value) for value in services), ('missing trace service', service, services))
        check(any(record.get('transactionId') == self.trace_transaction for record in records), 'Trace is missing transactionId')
        check(not any('accessToken' in record or 'password' in record for record in records), 'Structured logs contain credentials')
        self.passed('JSON logs correlate the same requestId across gateway, transaction, account and payment with transactionId')

    def stop(self, service, kill=False):
        self.stopped.add(service)
        compose('kill', '-s', 'SIGKILL', service) if kill else compose('stop', '-t', '2', service)

    def restore(self, service):
        compose('start', service)
        healthy([service])
        self.stopped.discard(service)

    def faults(self):
        try:
            self.stop('report-service')
            status, dashboard, _ = api('GET', '/dashboard', token=self.a)
            check(status == 200 and dashboard['accounts'] and dashboard['monthSummary'] is None
                  and 'report' in dashboard['degraded'], ('dashboard report degradation', status, dashboard))
            txn = self.transfer()
            poll(lambda: mq('/queues/%2F/report.events').get('messages_ready', 0) > 0,
                 timeout=10, interval=1, description='durable report backlog')
        finally:
            self.restore('report-service')
        poll(lambda: int(sql('report_db', f"SELECT count(*) FROM activity_records WHERE transaction_id='{txn['id']}'")) == 1,
             timeout=30, interval=1, description='report catch-up after restart')
        self.passed('report stopped: dashboard degraded gracefully, durable queue retained event, catch-up within 30s of restart')

        unavailable = self.fixture('DOWN')
        before = ok('GET', '/accounts/' + self.source['id'], token=self.a)
        try:
            self.stop('payment-service')
            status, txn, _ = self.payment(unavailable)
            check(status == 201 and txn['status'] == 'FAILED' and txn['failureReason'] == 'PAYMENT_UNAVAILABLE', ('payment unavailable', status, txn))
            after = ok('GET', '/accounts/' + self.source['id'], token=self.a)
            check(after['balance'] == before['balance'] and after['availableBalance'] == before['availableBalance'], 'Unavailable payment did not release hold')
            self.transfer()
        finally:
            self.restore('payment-service')
        self.passed('payment stopped: bill payment compensated, transfer remained available')

        slow = self.fixture('KILL', 'SLOW' + self.run + 'K')
        key = 'kill-' + self.run
        started = time.monotonic()
        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(self.payment, slow, key)
            try:
                def held():
                    found = rows('transaction_db', f"SELECT id,status FROM transactions WHERE user_id='{self.user['id']}' AND idempotency_key='{key}'")
                    return found[0] if found and found[0]['status'] == 'FUNDS_HELD' else None
                txn = poll(held, timeout=15, interval=.2, description='in-flight payment funds held')
                self.stop('transaction-service', kill=True)
            finally:
                self.restore('transaction-service')
            # The initial gateway request can report 5xx after its upstream is killed.
            try:
                future.result(timeout=30)
            except Exception:
                pass
        final = self.final(txn, timeout=max(1, 120 - (time.monotonic() - started)))
        check(time.monotonic() - started < 120, 'Transaction kill recovery exceeded two minutes')
        check(final['status'] == 'COMPLETED' or final['failureReason'] == 'TIMEOUT_CANCELLED', ('recovery final', final))
        if final['status'] == 'COMPLETED':
            self.expected_bills += slow['amount']
        check(not ok('GET', '/accounts/' + self.source['id'], token=self.a)['activeHolds'], 'Killed transaction left active holds')
        self.passed('transaction killed mid-SLOW payment: recovery finalized consistently within 120s')

    def performance(self):
        self.fund(2_000_000)
        for i in range(1000):
            self.transfer()
            if (i + 1) % 100 == 0:
                print(f'BENCHMARK {i + 1}/1000 real transfers', flush=True)
        p95 = sorted(self.timings)[math.ceil(len(self.timings) * .95) - 1]
        check(p95 < 1, f'Transfer p95 {p95:.3f}s exceeds 1 second')
        query = urllib.parse.urlencode({'accountId': self.source['id'], 'from': self.first, 'to': self.date})
        poll(lambda: len(ok('GET', '/reports/transactions/export?' + query, token=self.a)['rows']) >= 1000,
             timeout=30, interval=1, description='1000 report rows')
        started = time.monotonic()
        status, pdf, _ = api('GET', '/reports/transactions/export?' + query + '&format=pdf', token=self.a)
        duration = time.monotonic() - started
        check(status == 200 and pdf.startswith(b'%PDF-'), ('1000-row PDF', status))
        check(duration < 5, f'1000-row PDF {duration:.3f}s exceeds 5 seconds')
        self.passed(f'1000 real transfers p95={p95:.3f}s; PDF >=1000 rows {duration:.3f}s')

    def run_all(self, args):
        try:
            self.setup()
            self.cash_and_transfers()
            self.security()
            self.internal_races()
            self.bills()
            self.saved_bills()
            if args.faults:
                self.faults()
            if args.performance:
                self.performance()
            self.reports()
            self.tracing()
            reconcile()
            self.passed('NFR-01 money/holds and NFR-14 source/report reconciliation')
            print('All acceptance checks passed. Fixture run: ' + self.run, flush=True)
        finally:
            for service in list(self.stopped):
                self.restore(service)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--faults', action='store_true', help='Exercise service outages and transaction crash recovery; always restore services')
    parser.add_argument('--performance', action='store_true', help='Create 1000 real transfers and measure p95/PDF latency')
    Acceptance().run_all(parser.parse_args())
