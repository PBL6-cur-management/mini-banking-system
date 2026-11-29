import { CircleCheck, CircleX, Loader2 } from 'lucide-react';
import { Link } from 'react-router';
import type { TransactionDto } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { FAILURE_REASON_LABEL, TXN_STATUS_LABEL } from '../../shared/labels/transaction-labels';
import { MoneyText } from '../../shared/ui/MoneyText';

export function TransactionStatusHero({ transaction: t, pollingGaveUp }: { transaction: TransactionDto; pollingGaveUp: boolean }) {
  const final = t.status === 'COMPLETED' || t.status === 'FAILED';
  const StatusIcon = t.status === 'COMPLETED' ? CircleCheck : t.status === 'FAILED' ? CircleX : Loader2;
  return <div className="border-b border-gray-200 pb-5" role="status" aria-live="polite">
    <div className="flex items-center gap-3"><StatusIcon aria-hidden="true" className={`size-6 shrink-0 ${t.status === 'COMPLETED' ? 'text-credit' : t.status === 'FAILED' ? 'text-debit' : 'animate-spin text-brand-600'}`} /><h1 className="text-xl font-semibold">{t.status === 'COMPLETED' ? 'Giao dịch thành công' : t.status === 'FAILED' ? 'Giao dịch thất bại' : TXN_STATUS_LABEL[t.status]}</h1></div>
    {t.status === 'FAILED' && t.failureReason && <p className="mt-3 text-sm text-debit">{FAILURE_REASON_LABEL[t.failureReason]}</p>}
    {!final && <p className="mt-3 text-sm text-gray-500">Kết quả sẽ tự cập nhật khi giao dịch hoàn tất.</p>}
    {pollingGaveUp && <p className="mt-3 text-sm text-gray-600">Giao dịch đang được xử lý. Kiểm tra lại trong <Link className="text-brand-600 underline" to={PATHS.transactions}>Lịch sử giao dịch</Link>.</p>}
    <div className="mt-5 flex flex-wrap items-baseline justify-between gap-3"><span className="text-sm text-gray-500">{t.status === 'COMPLETED' ? 'Số tiền đã thực hiện' : 'Số tiền yêu cầu'}</span><MoneyText amount={t.amount} className="text-xl font-semibold" /></div>
  </div>;
}
