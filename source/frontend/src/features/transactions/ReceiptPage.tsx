import { Link, Navigate, useParams } from 'react-router';
import { PATHS } from '../../app/paths';
import { Button } from '../../shared/ui/Button';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Spinner } from '../../shared/ui/Spinner';
import { Receipt } from './Receipt';
import { useTransaction } from './transaction-queries';

export function ReceiptPage() {
  const { id = '' } = useParams();
  const { data: t, isError, error, refetch } = useTransaction(id);
  if (isError) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!t) return <Spinner />;
  if (t.status !== 'COMPLETED') return <Navigate to={PATHS.transaction(t.id)} replace />;
  return (
    <main className="mx-auto max-w-sm bg-white p-6 text-slate-900 print:max-w-none print:p-0">
      <div className="no-print mb-4 flex items-center justify-between print:hidden">
        <Link to={PATHS.transaction(t.id)} className="text-sm text-brand-600 hover:underline">Quay lại</Link>
        <Button onClick={() => window.print()}>In / Lưu PDF</Button>
      </div>
      <Receipt transaction={t} />
    </main>
  );
}
