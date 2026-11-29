import type { ActivityKind } from '../../api/report/types';
import { FAILURE_REASON_LABEL } from '../../shared/labels/transaction-labels';
import type { FailureReason } from '../../api/transaction/types';
import { toVnDateKey } from '../../shared/format/date';

export const REPORTS_QUERY_KEY = ['reports'] as const;
export const ACTIVITY_KIND_LABEL: Record<ActivityKind, string> = { TRANSFER: 'Chuyển tiền', BILL_PAYMENT: 'Thanh toán hóa đơn', DEPOSIT: 'Nạp tại quầy', WITHDRAWAL: 'Rút tại quầy' };
export const todayVn = () => toVnDateKey(new Date().toISOString());
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export function rangeError(from: string, to: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return 'Chọn ngày bắt đầu và ngày kết thúc.';
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (!Number.isFinite(days) || days < 1) return 'Ngày kết thúc phải từ ngày bắt đầu trở đi.';
  if (days > 366) return 'Chọn khoảng thời gian tối đa 366 ngày.';
  return undefined;
}
export const failureLabel = (reason: string) => FAILURE_REASON_LABEL[reason as FailureReason] ?? reason;
