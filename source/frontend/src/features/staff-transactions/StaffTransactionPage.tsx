import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { FAILURE_REASON_LABEL, TXN_KIND_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE, isFinalStatus } from '../../shared/labels/transaction-labels';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { transactionQueryKey } from '../transactions/transaction-queries';
import { isStuck, MONITOR_REFRESH_MS } from './monitor.constants';
import { StatusTimeline } from './StatusTimeline';

const LINK_CLASS = 'text-brand-600 hover:underline';

export function StaffTransactionPage() {
  const { id = '' } = useParams();
  const detail = useQuery({
    queryKey: [...transactionQueryKey(id), 'staff'],
    queryFn: () => transactionApi.staffGet(id),
    refetchInterval: (q) => (q.state.data && !isFinalStatus(q.state.data.status) ? MONITOR_REFRESH_MS : false),
  });
  if (detail.isError) return <ErrorState error={detail.error} onRetry={() => void detail.refetch()} />;
  if (!detail.data) return <Spinner />;
  const t = detail.data;
  return (
    <>
      <Link to={PATHS.staff.transactions} className="mb-4 inline-flex items-center gap-1 text-sm text-brand-600 hover:underline">
        <ArrowLeft className="size-4" /> Giám sát giao dịch
      </Link>
      <PageHeader title="Chi tiết giao dịch" />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div><p className="mb-1 text-sm text-gray-500">{t.status === 'COMPLETED' ? 'Số tiền đã thực hiện' : 'Số tiền yêu cầu'}</p><MoneyText amount={t.amount} className="text-xl font-semibold" /></div>
            <Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>
          </div>
          {t.status === 'FAILED' && t.failureReason && <Alert tone="error">{FAILURE_REASON_LABEL[t.failureReason]}</Alert>}
          {isStuck(t) && <Alert tone="warning">Giao dịch chưa hoàn tất quá 60 giây; tác vụ nền sẽ xử lý lại.</Alert>}
          <dl className="space-y-3 text-sm">
            <Field label="Mã giao dịch" value={t.id} />
            <Field label="Loại" value={TXN_KIND_LABEL[t.kind]} />
            <Field label="Khách hàng"><Link className={LINK_CLASS} to={PATHS.staff.customer(t.userId)}>{t.userId}</Link></Field>
            <Field label="Tài khoản nguồn"><Link className={LINK_CLASS} to={PATHS.staff.account(t.fromAccountId)}>{t.fromAccountNumber ?? t.fromAccountId}</Link></Field>
            {t.kind === 'TRANSFER'
              ? <Field label="Đến" value={`${t.toMaskedName ?? ''} · ${t.toAccountNumber ?? ''}`} />
              : <><Field label="Nhà cung cấp" value={t.billerCode ?? '—'} /><Field label="Mã hóa đơn" value={t.billCode ?? '—'} /></>}
            <Field label="Nội dung" value={t.description ?? '—'} />
            <Field label="Tạo lúc" value={formatDateTime(t.createdAt)} />
            <Field label="Cập nhật lúc" value={formatDateTime(t.updatedAt)} />
            <Field label="Hoàn tất lúc" value={t.completedAt ? formatDateTime(t.completedAt) : '—'} />
          </dl>
        </Card>
        <Card>
          <h2 className="mb-4 text-lg font-semibold">Lịch sử trạng thái</h2>
          <StatusTimeline history={t.history} />
        </Card>
      </div>
    </>
  );
}

function Field({ label, value, children }: { label: string; value?: string; children?: React.ReactNode }) {
  return <div className="grid gap-1 border-b border-gray-100 pb-3 sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="text-gray-500">{label}</dt><dd className="break-all">{value ?? children}</dd></div>;
}
