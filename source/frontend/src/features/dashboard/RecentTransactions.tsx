import { ArrowUpRight, Receipt, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { PATHS } from '../../app/paths';
import type { TransactionDto, TxnKind, TxnStatus } from '../../api/transaction/types';
import { formatDateTime } from '../../shared/format/date';
import { txnTitle, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { EmptyState } from '../../shared/ui/EmptyState';
import { MoneyText } from '../../shared/ui/MoneyText';

const COMPLETED_STATUS: TxnStatus = 'COMPLETED';
const KIND_ICON: Record<TxnKind, LucideIcon> = { TRANSFER: ArrowUpRight, BILL_PAYMENT: Receipt };

export function RecentTransactions({ items, degraded, onRetry }: {
  items: TransactionDto[] | null;
  degraded: boolean;
  onRetry: () => void;
}) {
  return (
    <Card className='space-y-4'>
      <h2 className='text-lg font-semibold'>Giao dịch gần đây</h2>
      {degraded ? (
        <Alert tone='warning'>
          <p>Chưa tải được giao dịch gần đây.</p>
          <Button variant='ghost' className='mt-2' onClick={() => onRetry()}>Thử lại</Button>
        </Alert>
      ) : !items?.length ? <EmptyState title='Chưa có giao dịch' /> : (
        <ul className='divide-y divide-gray-100'>
          {items.map((transaction) => {
            const KindIcon = KIND_ICON[transaction.kind];
            return (
              <li key={transaction.id}>
                <Link to={PATHS.transaction(transaction.id)} className='flex items-start gap-3 py-4 hover:bg-gray-50'>
                <span className='shrink-0 rounded-full bg-brand-50 p-2.5 text-brand-600'>
                  <KindIcon className='size-5' />
                </span>
                <div className='min-w-0 flex-1'>
                  <p className='break-words text-sm font-medium'>{txnTitle(transaction)}</p>
                  <p className='mt-1 text-xs text-gray-500'>{formatDateTime(transaction.createdAt)}</p>
                </div>
                <div className='flex shrink-0 flex-col items-end gap-2'>
                  <MoneyText amount={transaction.amount} sign='OUT' className='text-sm font-semibold' />
                  {transaction.status !== COMPLETED_STATUS && (
                    <Badge tone={TXN_STATUS_TONE[transaction.status]}>{TXN_STATUS_LABEL[transaction.status]}</Badge>
                  )}
                </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Link to={PATHS.transactions} className='block text-sm text-brand-600 hover:underline'>Xem tất cả</Link>
    </Card>
  );
}
