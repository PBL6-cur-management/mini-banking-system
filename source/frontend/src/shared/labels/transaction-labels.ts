import type { Actor, FailureReason, TransactionDto, TxnKind, TxnStatus } from '../../api/transaction/types';
import type { BadgeTone } from '../ui/Badge';

const TRANSFER_KIND: TxnKind = 'TRANSFER';

export const TXN_KIND_LABEL: Record<TxnKind, string> = {
  TRANSFER: 'Chuyển tiền',
  BILL_PAYMENT: 'Thanh toán hóa đơn',
};

export const TXN_STATUS_LABEL: Record<TxnStatus, string> = {
  PENDING: 'Đang xử lý',
  FUNDS_HELD: 'Đang xử lý',
  PAYMENT_CONFIRMED: 'Đang hoàn tất',
  COMPENSATING: 'Đang hoàn tiền',
  COMPLETED: 'Thành công',
  FAILED: 'Thất bại',
};

export const TXN_STATUS_TONE: Record<TxnStatus, BadgeTone> = {
  PENDING: 'neutral',
  FUNDS_HELD: 'neutral',
  PAYMENT_CONFIRMED: 'neutral',
  COMPENSATING: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
};

export function txnTitle(transaction: TransactionDto): string {
  return transaction.kind === TRANSFER_KIND
    ? `Chuyển đến ${transaction.toMaskedName ?? transaction.toAccountNumber ?? ''}`
    : `Thanh toán ${transaction.billerCode ?? ''} · ${transaction.billCode ?? ''}`;
}

export const FAILURE_REASON_LABEL: Record<FailureReason, string> = {
  INSUFFICIENT_FUNDS: 'Số dư khả dụng không đủ',
  ACCOUNT_NOT_FOUND: 'Không tìm thấy tài khoản',
  ACCOUNT_FROZEN: 'Tài khoản đang bị khóa',
  ACCOUNT_CLOSED: 'Tài khoản đã đóng',
  SAME_ACCOUNT: 'Không thể chuyển đến chính tài khoản nguồn',
  AMOUNT_MISMATCH: 'Số tiền không khớp với hóa đơn',
  BILL_NOT_FOUND: 'Không tìm thấy hóa đơn',
  BILL_ALREADY_PAID: 'Hóa đơn đã được thanh toán',
  PAYMENT_DECLINED: 'Nhà cung cấp từ chối thanh toán',
  PAYMENT_UNAVAILABLE: 'Dịch vụ thanh toán tạm thời gián đoạn',
  TIMEOUT_CANCELLED: 'Giao dịch đã bị hủy do quá thời gian xử lý',
};

export const ACTOR_LABEL: Record<Actor, string> = { REQUEST: 'Yêu cầu', RECOVERY_JOB: 'Tự động xử lý lại' };

export const isFinalStatus = (status: TxnStatus) => status === 'COMPLETED' || status === 'FAILED';
