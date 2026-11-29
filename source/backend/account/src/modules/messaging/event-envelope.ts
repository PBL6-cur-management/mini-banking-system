export const EVENTS_EXCHANGE = 'minibank.events';
export const EventType = { ACCOUNT_DEPOSITED: 'account.deposited', ACCOUNT_WITHDRAWN: 'account.withdrawn' } as const;
export type EventType = (typeof EventType)[keyof typeof EventType];
export interface EventEnvelope<T> {
  eventId: string; type: EventType; occurredAt: string; userId: string; requestId: string | null; data: T;
}
export interface CashEventData {
  cashOperationId: string; accountId: string; accountNumber: string; amount: number; staffId: string;
}
