import type { FailureReason } from '../../features/transactions/domain/failure-reason';
import type { TxnKind } from '../../features/transactions/domain/txn-kind';

export const EVENTS_EXCHANGE = 'minibank.events';
export const EventType = { TRANSACTION_COMPLETED: 'transaction.completed', TRANSACTION_FAILED: 'transaction.failed' } as const;
export type EventType = (typeof EventType)[keyof typeof EventType];
export interface EventEnvelope<T> {
  eventId: string; type: EventType; occurredAt: string; userId: string; requestId: string | null; data: T;
}
export interface TransactionEventData {
  transactionId: string; kind: TxnKind; amount: number;
  fromAccountId: string; fromAccountNumber: string | null;
  toAccountId: string | null; toAccountNumber: string | null; toUserId: string | null;
  billerCode: string | null; billCode: string | null; failureReason: FailureReason | null;
}
