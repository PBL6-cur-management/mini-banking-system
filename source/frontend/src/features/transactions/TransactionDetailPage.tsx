import { Link, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { FAILURE_REASON_LABEL, TXN_KIND_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { useTransaction } from './transaction-queries';
import { TransactionTracking } from './TransactionTracking';

export function TransactionDetailPage() {
  const { id = '' } = useParams();
  const tracking = useTransaction(id);
  const { data: t, isError, error, refetch } = tracking;
  if (isError && !t) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!t) return <Spinner />;
  const recipient = t.kind === 'TRANSFER'
    ? [{ label: 'Đến', value: `${t.toMaskedName ?? ''} · ${t.toAccountNumber ?? ''}` }]
    : [{ label: 'Nhà cung cấp', value: t.billerCode ?? '—' }, { label: 'Mã hóa đơn', value: t.billCode ?? '—' }];
  const rows = [
    { label: 'Loại', value: TXN_KIND_LABEL[t.kind] },
    { label: 'Từ tài khoản', value: t.fromAccountNumber ?? '—' },
    ...recipient,
    { label: 'Nội dung', value: t.description ?? '—' },
    { label: 'Thời gian tạo', value: formatDateTime(t.createdAt) },
    { label: 'Hoàn tất lúc', value: t.completedAt ? formatDateTime(t.completedAt) : '—' },
  ];
  return (
    <>
      <Link to={PATHS.transactions} className="mb-4 inline-flex items-center gap-1 text-sm text-brand-600 hover:underline">
        <ArrowLeft className="size-4" /> Lịch sử giao dịch
      </Link>
      <PageHeader title="Chi tiết giao dịch" />
      <Card className="form-sheet max-w-2xl space-y-5">
        <TransactionTracking transaction={t} query={tracking} />
        <div className="flex items-center justify-between gap-3">
          <div><p className="mb-1 text-sm text-gray-500">{t.status === 'COMPLETED' ? 'Số tiền đã thực hiện' : 'Số tiền yêu cầu'}</p><MoneyText amount={t.amount} className="text-xl font-semibold" /></div>
          <Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>
        </div>
        {t.status === 'FAILED' && t.failureReason && <Alert tone="error">{FAILURE_REASON_LABEL[t.failureReason]}</Alert>}
        <dl className="space-y-3 text-sm">
          {rows.map((r) => <div key={r.label} className="grid gap-1 border-b border-gray-100 pb-3 sm:grid-cols-[150px_minmax(0,1fr)]"><dt className="text-gray-500">{r.label}</dt><dd className="break-words">{r.value}</dd></div>)}
          <div>
            <dt className="text-gray-500">Mã giao dịch</dt>
            <dd className="flex items-center gap-2 break-all">{t.id}
              <Button variant="ghost" className="h-8 shrink-0 whitespace-nowrap px-2 text-xs" onClick={() => void navigator.clipboard?.writeText(t.id)}>Sao chép</Button>
            </dd>
          </div>
        </dl>
        {t.status === 'COMPLETED' && (
          <Link to={PATHS.receipt(t.id)} className="inline-flex h-11 items-center rounded-lg bg-brand-600 px-4 font-medium text-white hover:bg-brand-700">
            Xem biên lai
          </Link>
        )}
      </Card>
    </>
  );
}
