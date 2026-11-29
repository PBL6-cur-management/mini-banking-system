import clsx from 'clsx';
import { ArrowUpRight, Receipt, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import type { TransactionDto, TxnKind } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { TXN_STATUS_LABEL, TXN_STATUS_TONE, txnTitle } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';
import { MoneyText } from '../../shared/ui/MoneyText';

const KIND_ICON: Record<TxnKind, LucideIcon> = { TRANSFER: ArrowUpRight, BILL_PAYMENT: Receipt };

export function TransactionRow({ transaction: t }: { transaction: TransactionDto }) {
  const KindIcon = KIND_ICON[t.kind];
  return (
    <Link to={PATHS.transaction(t.id)} className="flex items-start gap-3 border-b border-gray-100 py-4 hover:bg-gray-50">
      <span className="shrink-0 rounded-full bg-brand-50 p-2.5 text-brand-600"><KindIcon className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium">{txnTitle(t)}</p>
        <p className="mt-1 text-xs text-gray-500">{formatDateTime(t.createdAt)}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2">
        <MoneyText amount={t.amount} sign="OUT" className={clsx('text-sm font-semibold', t.status === 'FAILED' && 'line-through opacity-60')} />
        {t.status !== 'COMPLETED' && <Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>}
      </div>
    </Link>
  );
}
