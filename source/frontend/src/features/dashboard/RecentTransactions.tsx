import { Link } from 'react-router';
import { PATHS } from '../../app/paths';
import type { TransactionDto } from '../../api/transaction/types';
import { formatDateTime } from '../../shared/format/date';
import { txnTitle, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { EmptyState } from '../../shared/ui/EmptyState';
import { TransactionAmount, TransactionIdentity } from '../transactions/TransactionIdentity';


export function RecentTransactions({ items, degraded, onRetry }: {
  items: TransactionDto[] | null;
  degraded: boolean;
  onRetry: () => void;
}) {
  return (
    <section className='activity-surface space-y-3'>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className='text-lg font-semibold'>Giao dịch gần đây</h2><Link to={PATHS.transactions} className='text-sm font-medium text-brand-600 hover:underline'>Xem tất cả</Link></div>
      {degraded ? (
        <Alert tone='warning'>
          <p>Chưa tải được giao dịch gần đây.</p>
          <Button variant='ghost' className='mt-2' onClick={() => onRetry()}>Thử lại</Button>
        </Alert>
      ) : !items?.length ? <EmptyState title='Chưa có giao dịch' /> : (
        <ul className='divide-y divide-gray-100'>
          {items.map((transaction) => {
            return (
              <li key={transaction.id}>
                <Link to={PATHS.transaction(transaction.id)} className='register-row'>
                <TransactionIdentity transaction={transaction} />
                <div className='min-w-0 flex-1'>
                  <p className='break-words text-sm font-medium'>{txnTitle(transaction)}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><p className='text-xs text-gray-500'>{formatDateTime(transaction.createdAt)}</p><Badge tone={TXN_STATUS_TONE[transaction.status]}>{TXN_STATUS_LABEL[transaction.status]}</Badge></div>
                </div>
                <TransactionAmount transaction={transaction} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
