import clsx from 'clsx';
import type { StatusHistoryDto } from '../../api/transaction/types';
import { formatDateTime } from '../../shared/format/date';
import { ACTOR_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { Badge } from '../../shared/ui/Badge';

const DOT_CLASS = { success: 'bg-credit', danger: 'bg-debit', warning: 'bg-warning', neutral: 'bg-gray-400' } as const;
const INITIAL_LABEL = 'Khởi tạo';

export function StatusTimeline({ history }: { history: StatusHistoryDto[] }) {
  return (
    <ol className="space-y-4">
      {history.map((h, index) => (
        <li key={`${h.createdAt}-${index}`} className="flex gap-3">
          <span className={clsx('mt-1.5 size-3 shrink-0 rounded-full', DOT_CLASS[TXN_STATUS_TONE[h.toStatus]])} />
          <div className="min-w-0 text-sm">
            <p className="font-medium">{h.fromStatus ? TXN_STATUS_LABEL[h.fromStatus] : INITIAL_LABEL} → {TXN_STATUS_LABEL[h.toStatus]}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-gray-500">
              {formatDateTime(h.createdAt)}
              <Badge tone={h.actor === 'RECOVERY_JOB' ? 'warning' : 'neutral'}>{ACTOR_LABEL[h.actor]}</Badge>
            </p>
            {h.note && <p className="mt-1 break-all font-mono text-xs">{h.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
