export const FailureReason = {
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  ACCOUNT_NOT_FOUND: 'ACCOUNT_NOT_FOUND',
  ACCOUNT_FROZEN: 'ACCOUNT_FROZEN',
  ACCOUNT_CLOSED: 'ACCOUNT_CLOSED',
  SAME_ACCOUNT: 'SAME_ACCOUNT',
  AMOUNT_MISMATCH: 'AMOUNT_MISMATCH',
  BILL_NOT_FOUND: 'BILL_NOT_FOUND',
  BILL_ALREADY_PAID: 'BILL_ALREADY_PAID',
  PAYMENT_DECLINED: 'PAYMENT_DECLINED',
  PAYMENT_UNAVAILABLE: 'PAYMENT_UNAVAILABLE',
  TIMEOUT_CANCELLED: 'TIMEOUT_CANCELLED',
} as const;
export type FailureReason = (typeof FailureReason)[keyof typeof FailureReason];

/** Account codes that end a transfer as FAILED. */
export const TRANSFER_FAILURES: ReadonlySet<string> = new Set([
  FailureReason.ACCOUNT_NOT_FOUND,
  FailureReason.ACCOUNT_FROZEN,
  FailureReason.ACCOUNT_CLOSED,
  FailureReason.INSUFFICIENT_FUNDS,
  FailureReason.SAME_ACCOUNT,
]);

/** Account codes that end a bill payment at the hold step. A hold has one account, so SAME_ACCOUNT is absent. */
export const HOLD_FAILURES: ReadonlySet<string> = new Set([
  FailureReason.ACCOUNT_NOT_FOUND,
  FailureReason.ACCOUNT_FROZEN,
  FailureReason.ACCOUNT_CLOSED,
  FailureReason.INSUFFICIENT_FUNDS,
]);

/** Payment codes that send a bill payment to compensation. */
export const PAYMENT_FAILURES: ReadonlySet<string> = new Set([
  FailureReason.BILL_NOT_FOUND,
  FailureReason.PAYMENT_DECLINED,
  FailureReason.BILL_ALREADY_PAID,
  FailureReason.AMOUNT_MISMATCH,
  FailureReason.TIMEOUT_CANCELLED,
]);

export const isFailureReason = (code: string): code is FailureReason =>
  (Object.values(FailureReason) as string[]).includes(code);
