import { Link } from 'react-router';
import type { MonthSummary } from '../../api/dashboard/types';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { MoneyText } from '../../shared/ui/MoneyText';

export function MonthSummaryCard({ summary, degraded, onRetry }: { summary: MonthSummary | null; degraded: boolean; onRetry: () => void }) {
  const title = summary ? `Thu chi tháng ${summary.month.split('-').reverse().join('/')}` : 'Thu chi tháng này';
  return <section className="flow-surface"><h2 className="mb-4 text-base font-semibold">{title}</h2>
    {degraded || !summary ? <Alert tone="warning"><p>Báo cáo tạm thời chưa sẵn sàng.</p><Button variant="ghost" className="mt-2" onClick={onRetry}>Thử lại</Button></Alert> : <>
      <dl className="divide-y divide-gray-200 text-sm"><div className="flex flex-wrap justify-between gap-3 py-3"><dt className="text-gray-500">Tiền vào</dt><dd><MoneyText amount={summary.totalIn} sign="IN" className="font-semibold" /></dd></div><div className="flex flex-wrap justify-between gap-3 py-3"><dt className="text-gray-500">Tiền ra</dt><dd><MoneyText amount={summary.totalOut} sign="OUT" className="font-semibold" /></dd></div></dl>
      <p className="mt-4 text-xs text-gray-500">Số liệu cập nhật đến: {summary.dataAsOf ? formatDateTime(summary.dataAsOf) : 'chưa nhận giao dịch'}.</p>
      <Link className="mt-4 inline-block text-sm text-brand-600 hover:underline" to={PATHS.reports}>Xem báo cáo thu chi</Link>
    </>}
  </section>;
}
