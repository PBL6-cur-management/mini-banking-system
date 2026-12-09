import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { TransactionDto } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { isFinalStatus, txnTitle } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Spinner } from '../../shared/ui/Spinner';
import { ACCOUNTS_QUERY_KEY } from '../accounts/account-queries';
import { SaveRecipientAction } from './SaveRecipientAction';
import { DASHBOARD_QUERY_KEY } from '../dashboard/DashboardPage';
import { TransactionStatusHero } from './TransactionStatusHero';
import { useTransaction } from './transaction-queries';
import { TransactionTracking } from './TransactionTracking';
import { BILLS_QUERY_KEY, SAVED_BILLS_QUERY_KEY } from '../payments/payment-queries';
import { REPORTS_QUERY_KEY } from '../reports/report-utils';

export function TransactionResultPage() {
  const { id = '' } = useParams();
  const locationState = useLocation().state as { replayed?: boolean; requestId?: string | null } | null;
  const replayed = locationState?.replayed === true;
  const tracking = useTransaction(id);
  const { data: t, isError, error, refetch } = tracking;
  const qc = useQueryClient();
  const final = !!t && isFinalStatus(t.status);

  // A 202 that finishes later changes balances after the confirm's invalidation already ran.
  useEffect(() => {
    if (final) {
      void qc.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: BILLS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: SAVED_BILLS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: REPORTS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: ['daily-transfer-limit'] });
    }
  }, [final, qc]);

  if (isError && !t) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!t) return <Spinner />;
  return (
    <Card className="form-sheet max-w-xl">
      <TransactionStatusHero transaction={t} />
      <TransactionTracking transaction={t} query={tracking} />
      {replayed && <Badge tone="neutral">Đã ghi trước đó</Badge>}
      <dl className="mt-4 space-y-3 text-left text-sm">
        <Row label={t.kind === 'TRANSFER' ? 'Người nhận' : 'Hóa đơn'} value={txnTitle(t)} />
        <Row label="Từ tài khoản" value={t.fromAccountNumber ?? '—'} />
        <Row label="Thời gian" value={formatDateTime(t.completedAt ?? t.createdAt)} />
        <div>
          <dt className="text-gray-500">Mã giao dịch</dt>
          <dd className="flex items-center gap-2 break-all">{t.id}
            <Button variant="ghost" className="h-8 shrink-0 whitespace-nowrap px-2 text-xs" onClick={() => void navigator.clipboard?.writeText(t.id)}>Sao chép</Button>
          </dd>
        </div>
      </dl>
      <ResultActions transaction={t} requestId={locationState?.requestId ?? t.requestId} />
    </Card>
  );
}

function ResultActions({ transaction: t, requestId }: { transaction: TransactionDto; requestId?: string | null }) {
  const transferDone = t.kind === 'TRANSFER' && t.status === 'COMPLETED';
  return (
    <div className="no-print mt-6 flex flex-wrap gap-2 border-t border-gray-200 pt-5">
      {t.status === 'COMPLETED' && <Link to={PATHS.receipt(t.id)} state={{ requestId }} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-600 px-4 font-medium text-white hover:bg-brand-700">Xem &amp; in biên lai</Link>}
      {transferDone && t.toAccountNumber && <SaveRecipientAction accountNumber={t.toAccountNumber} />}
      {t.kind === 'TRANSFER' && <LinkButton to={PATHS.transfer} secondary>Giao dịch mới</LinkButton>}
      {t.kind === 'BILL_PAYMENT' && <LinkButton to={PATHS.bills} secondary>Thanh toán hóa đơn khác</LinkButton>}
      <LinkButton to={PATHS.home} secondary>Về trang chủ</LinkButton>
    </div>
  );
}

function LinkButton({ to, secondary, children }: { to: string; secondary?: boolean; children: string }) {
  const tone = secondary ? 'border border-gray-300 bg-white text-ink hover:bg-gray-50' : 'bg-brand-600 text-white hover:bg-brand-700';
  return <Link to={to} className={`inline-flex h-11 items-center justify-center rounded-lg px-4 font-medium ${tone}`}>{children}</Link>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="grid gap-1 sm:grid-cols-[140px_minmax(0,1fr)]"><dt className="text-gray-500">{label}</dt><dd className="break-words">{value}</dd></div>;
}
