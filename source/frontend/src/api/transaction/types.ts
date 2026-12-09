export type TxnKind = 'TRANSFER' | 'BILL_PAYMENT';
export type TxnStatus = 'PENDING' | 'FUNDS_HELD' | 'PAYMENT_CONFIRMED' | 'COMPENSATING' | 'COMPLETED' | 'FAILED';
export type FailureReason =
  | 'INSUFFICIENT_FUNDS' | 'ACCOUNT_NOT_FOUND' | 'ACCOUNT_FROZEN' | 'ACCOUNT_CLOSED'
  | 'SAME_ACCOUNT' | 'AMOUNT_MISMATCH' | 'BILL_NOT_FOUND' | 'BILL_ALREADY_PAID'
  | 'PAYMENT_DECLINED' | 'PAYMENT_UNAVAILABLE' | 'TIMEOUT_CANCELLED';

export interface TransactionDto {
  requestId?: string | null;
  id: string;
  kind: TxnKind;
  status: TxnStatus;
  failureReason: FailureReason | null;
  amount: number;
  fromAccountId: string;
  fromAccountNumber: string | null;
  toAccountNumber: string | null;
  toMaskedName: string | null;
  billerCode: string | null;
  billCode: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export type Actor = 'REQUEST' | 'RECOVERY_JOB';
export interface CreateTransferRequest { fromAccountId: string; toAccountNumber: string; amount: number; description?: string }
export interface CreateBillPaymentRequest { fromAccountId: string; billerCode: string; billCode: string; amount: number }
export interface TransactionsQuery {
  kind?: TxnKind; status?: TxnStatus; from?: string; to?: string; userId?: string; id?: string; page?: number; pageSize?: number;
}
export interface StaffTransactionDto extends TransactionDto { userId: string }
export interface StatusHistoryDto { fromStatus: TxnStatus | null; toStatus: TxnStatus; actor: Actor; note: string | null; createdAt: string }
export interface TransactionDetailForStaffDto extends StaffTransactionDto { history: StatusHistoryDto[] }

export interface DailyTransferLimitResponse {
 date: string; dailyLimit: number; perTransactionLimit: number; usedAmount: number; remainingAmount: number; usedCount: number; utilizationPercent: number;
}