"""Read-only NFR-01 / NFR-14 checks across independently owned databases."""
import json
import time
from banklib import mq, rows, sql


def reconcile():
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        queue = mq('/queues/%2F/report.events')
        if queue.get('messages', 1) == 0 and queue.get('messages_unacknowledged', 1) == 0:
            break
        time.sleep(1)
    assert queue.get('messages', 1) == 0, 'Report event queue did not drain in 30 seconds'
    account = rows('account_db', '''SELECT COALESCE(sum(balance),0) AS balance,
        COALESCE(sum(available_balance),0) AS available FROM accounts''')[0]
    cash = rows('account_db', '''SELECT type,count(*) AS count,sum(amount) AS amount
        FROM cash_operations GROUP BY type''')
    cash = {r['type']: r for r in cash}
    paid = rows('payment_db', "SELECT count(*) AS count, COALESCE(sum(amount),0) AS amount FROM payments WHERE status='SUCCEEDED'")[0]
    expected = cash.get('DEPOSIT', {}).get('amount', 0) - cash.get('WITHDRAWAL', {}).get('amount', 0) - paid['amount']
    assert account['balance'] == expected, ('Money conservation', account, expected)
    active = int(sql('account_db', "SELECT count(*) FROM holds WHERE status='ACTIVE'"))
    pending = int(sql('transaction_db', "SELECT count(*) FROM transactions WHERE status NOT IN ('COMPLETED','FAILED')"))
    assert active == pending == 0, ('Unfinished transactions/holds', active, pending)
    inconsistent = int(sql('account_db', '''SELECT count(*) FROM accounts a WHERE available_balance < 0
        OR balance < 0 OR available_balance <> balance - COALESCE((SELECT sum(amount) FROM holds h
        WHERE h.account_id=a.id AND h.status='ACTIVE'),0)
        OR (status='CLOSED' AND EXISTS(SELECT 1 FROM holds h WHERE h.account_id=a.id AND h.status='ACTIVE'))'''))
    assert inconsistent == 0, 'Account balance/hold invariant failed'
    source = rows('transaction_db', "SELECT kind::text,status::text,count(*) AS count,sum(amount) AS amount FROM transactions GROUP BY kind,status")
    projected = rows('report_db', "SELECT kind::text,status::text,count(*) AS count,sum(amount) AS amount FROM activity_records GROUP BY kind,status")
    projected = {(r['kind'], r['status']): r for r in projected}
    for record in source:
        projection = projected.get((record['kind'], record['status']))
        assert projection and all(record[k] == projection[k] for k in ['count', 'amount']), ('Transaction projection mismatch', record, projection)
    for kind in ['DEPOSIT', 'WITHDRAWAL']:
        expected_cash = cash.get(kind, {'count': 0, 'amount': 0})
        projection = projected.get((kind, 'COMPLETED'), {'count': 0, 'amount': 0})
        assert all(expected_cash[k] == projection[k] for k in ['count', 'amount']), ('Cash projection mismatch', kind, expected_cash, projection)
    bills = projected.get(('BILL_PAYMENT', 'COMPLETED'), {'count': 0, 'amount': 0})
    assert all(paid[k] == bills[k] for k in ['count', 'amount']), ('Payment projection mismatch', paid, bills)
    result = {'moneyConserved': True, 'balanceAndHoldsConsistent': True, 'reportsMatchSources': True,
              'totalBalance': account['balance'], 'successfulBillPayments': paid['count']}
    print(json.dumps(result, indent=2))
    return result


if __name__ == '__main__':
    reconcile()
