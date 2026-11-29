import { HistoryRow, TransactionRow } from './domain/transaction-row';
import { StaffTransactionDto, StatusHistoryDto, TransactionDto } from './dto/transaction.dto';

export const toTransactionDto = (r: TransactionRow): TransactionDto => ({
  id: r.id, kind: r.kind, status: r.status, failureReason: r.failure_reason, amount: r.amount,
  fromAccountId: r.from_account_id, fromAccountNumber: r.from_account_number,
  toAccountNumber: r.to_account_number, toMaskedName: r.to_masked_name,
  billerCode: r.biller_code, billCode: r.bill_code, description: r.description,
  createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(),
  completedAt: r.completed_at?.toISOString() ?? null,
});

export const toStaffTransactionDto = (r: TransactionRow): StaffTransactionDto => ({ ...toTransactionDto(r), userId: r.user_id });

export const toStatusHistoryDto = (h: HistoryRow): StatusHistoryDto => ({
  fromStatus: h.from_status, toStatus: h.to_status, actor: h.actor, note: h.note, createdAt: h.created_at.toISOString(),
});
