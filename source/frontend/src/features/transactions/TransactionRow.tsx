import { Link } from 'react-router';
import type { TransactionDto } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { formatDateTime } from '../../shared/format/date';
import { TXN_STATUS_LABEL, TXN_STATUS_TONE, txnTitle } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';
import { TransactionAmount, TransactionIdentity } from './TransactionIdentity';


export function TransactionRow({ transaction: t }: { transaction: TransactionDto }) {
  return (
    <Link to={PATHS.transaction(t.id)} className="register-row">
      <TransactionIdentity transaction={t} />
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-medium">{txnTitle(t)}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><p className="text-xs text-gray-500">{formatDateTime(t.createdAt)}</p><Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge></div>
      </div>
      <TransactionAmount transaction={t} />
    </Link>
  );
}
