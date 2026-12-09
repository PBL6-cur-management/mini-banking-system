import { Copy } from 'lucide-react';
import { useToast } from '../../shared/toast/useToast';
import { Button } from '../../shared/ui/Button';
import type { TransactionDto } from '../../api/transaction/types';
import { maskAccountNumber } from '../../shared/format/account-number';
import { formatDateTime } from '../../shared/format/date';
import { formatVnd } from '../../shared/format/money';
import { TXN_KIND_LABEL } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';

export function Receipt({ transaction: t, requestId }: { transaction: TransactionDto; requestId?: string | null }) {
  const toast = useToast();
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); toast.success('Đã sao chép mã tham chiếu.'); }
    catch { toast.error('Không thể sao chép. Vui lòng chọn và sao chép mã thủ công.'); }
  }
  const rows = [
    { label: 'Mã giao dịch', value: t.id },
    ...(requestId ? [{ label: 'Mã truy vết (X-Request-Id)', value: requestId }] : []),
    { label: 'Thời gian', value: formatDateTime(t.completedAt ?? t.createdAt) },
    { label: 'Loại giao dịch', value: TXN_KIND_LABEL[t.kind] },
    { label: 'Từ tài khoản', value: t.fromAccountNumber ? maskAccountNumber(t.fromAccountNumber) : '—' },
    ...(t.kind === 'TRANSFER' ? [{ label: 'Đến tài khoản', value: `${t.toMaskedName ?? ''} · ${t.toAccountNumber ?? ''}` }] : [{ label: 'Nhà cung cấp', value: t.billerCode ?? '—' }, { label: 'Mã hóa đơn', value: t.billCode ?? '—' }]),
    { label: 'Nội dung', value: t.description ?? '—' },
  ];
  return <article className="text-sm"><header className="mb-6"><p className="mb-5 text-xl font-bold text-brand-700">MiniBank</p><h1 className="text-xl font-semibold">Biên lai giao dịch</h1><div className="mt-5 rounded-xl bg-[#eefaf8] px-5 py-5"><Badge tone="success">Giao dịch thành công</Badge><p className="mt-3 text-sm text-gray-600">Số tiền đã chuyển</p><p className="mt-1 text-[28px] font-semibold tabular-nums">{formatVnd(t.amount)}</p></div></header>
    <dl>{rows.map((r) => <div key={r.label} className="grid gap-2 border-b border-gray-200 py-3 sm:grid-cols-[150px_minmax(0,1fr)]"><dt className="text-gray-500">{r.label}</dt><dd className="break-all font-medium tabular-nums">{r.value}{(r.label === 'Mã giao dịch' || r.label === 'Mã truy vết (X-Request-Id)') && <Button variant="ghost" className="no-print ml-2 print:hidden" aria-label={`Sao chép ${r.label.toLowerCase()}`} onClick={() => void copy(r.value)}><Copy className="size-4"/>Sao chép</Button>}</dd></div>)}</dl>
    <p className="mt-6 max-w-prose text-xs text-gray-500">Biên lai điện tử có giá trị tra cứu, không thay thế chứng từ ngân hàng.</p>
  </article>;
}
