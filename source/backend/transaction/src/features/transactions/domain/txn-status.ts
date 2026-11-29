export const TxnStatus = {
  PENDING: 'PENDING',
  FUNDS_HELD: 'FUNDS_HELD',
  PAYMENT_CONFIRMED: 'PAYMENT_CONFIRMED',
  COMPENSATING: 'COMPENSATING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;
export type TxnStatus = (typeof TxnStatus)[keyof typeof TxnStatus];

export const FINAL_STATUSES: ReadonlySet<TxnStatus> = new Set([TxnStatus.COMPLETED, TxnStatus.FAILED]);
export const isFinal = (s: TxnStatus): boolean => FINAL_STATUSES.has(s);
