"""Repair the reporting read model from committed source records (ADR-08).

Does not change money, source transactions, or cash operations. Requires the
local Compose PostgreSQL and RabbitMQ management interface. Report deduplicates
both eventId and source operation, so this script can safely run repeatedly.
"""
import uuid
from banklib import publish, rows


def source_events():
    for record in rows('account_db', '''SELECT c.id,c.type,c.amount,c.staff_id,c.created_at,
            a.id AS account_id,a.account_number,a.owner_id
            FROM cash_operations c JOIN accounts a ON a.id=c.account_id'''):
        kind = 'account.deposited' if record['type'] == 'DEPOSIT' else 'account.withdrawn'
        yield {'eventId': str(uuid.uuid5(uuid.NAMESPACE_URL, 'minibank:' + kind + ':' + record['id'])),
               'type': kind, 'occurredAt': record['created_at'], 'userId': record['owner_id'],
               'requestId': 'admin-replay', 'data': {'cashOperationId': record['id'],
                   'accountId': record['account_id'], 'accountNumber': record['account_number'],
                   'amount': record['amount'], 'staffId': record['staff_id']}}
    for record in rows('transaction_db', "SELECT * FROM transactions WHERE status IN ('COMPLETED','FAILED')"):
        kind = 'transaction.completed' if record['status'] == 'COMPLETED' else 'transaction.failed'
        fields = {'transactionId': 'id', 'kind': 'kind', 'amount': 'amount',
                  'fromAccountId': 'from_account_id', 'fromAccountNumber': 'from_account_number',
                  'toAccountId': 'to_account_id', 'toAccountNumber': 'to_account_number',
                  'toUserId': 'to_user_id', 'billerCode': 'biller_code', 'billCode': 'bill_code',
                  'failureReason': 'failure_reason'}
        yield {'eventId': str(uuid.uuid5(uuid.NAMESPACE_URL, 'minibank:' + kind + ':' + record['id'])),
               'type': kind, 'occurredAt': record['completed_at'], 'userId': record['user_id'],
               'requestId': 'admin-replay', 'data': {key: record[field] for key, field in fields.items()}}


if __name__ == '__main__':
    count = 0
    for event in source_events():
        publish(event)
        count += 1
    print(f'Replayed {count} committed source events; no banking records changed.')
