import type { Actor } from '../domain/actor';
import type { FailureReason } from '../domain/failure-reason';
import type { TxnKind } from '../domain/txn-kind';
import type { TxnStatus } from '../domain/txn-status';

export interface TransactionDto {
  id: string; kind: TxnKind; status: TxnStatus; failureReason: FailureReason | null; amount: number;
  fromAccountId: string; fromAccountNumber: string | null; toAccountNumber: string | null; toMaskedName: string | null;
  billerCode: string | null; billCode: string | null; description: string | null;
  createdAt: string; updatedAt: string; completedAt: string | null;
}
export interface StaffTransactionDto extends TransactionDto { userId: string }
export interface StatusHistoryDto { fromStatus: TxnStatus | null; toStatus: TxnStatus; actor: Actor; note: string | null; createdAt: string }
export interface TransactionDetailForStaffDto extends StaffTransactionDto { history: StatusHistoryDto[] }
