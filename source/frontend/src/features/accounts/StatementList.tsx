import type { UseQueryResult } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import type { EntryDto } from '../../api/account/types';
import type { Page } from '../../api/types';
import { formatDateTime, formatDay, toVnDateKey } from '../../shared/format/date';
import { ENTRY_DIRECTION, ENTRY_TYPE_LABEL } from '../../shared/labels/entry-labels';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { Spinner } from '../../shared/ui/Spinner';

export function StatementList({ query }: { query: UseQueryResult<Page<EntryDto>, Error> }) {
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (query.data.items.length === 0) return <EmptyState title="Không có giao dịch trong khoảng thời gian này" />;
  const groups = new Map<string, EntryDto[]>();
  for (const entry of query.data.items) { const day = toVnDateKey(entry.createdAt); groups.set(day, [...(groups.get(day) ?? []), entry]); }
  return <div aria-busy={query.isFetching}>{[...groups].map(([day, entries]) => <section key={day}>
    <h3 className="sticky top-0 bg-gray-50 px-3 py-2 text-sm font-medium">{formatDay(entries[0].createdAt)}</h3>
    {entries.map((entry) => { const Icon = ENTRY_DIRECTION[entry.type] === 'IN' ? ArrowDownLeft : ArrowUpRight;
      return <div key={entry.id} className="flex items-center gap-3 border-b border-gray-100 py-4">
        <Icon className="size-5 shrink-0 text-gray-500" /><div className="min-w-0 flex-1"><p>{entry.description ?? ENTRY_TYPE_LABEL[entry.type]}</p>
          <p className="text-xs text-gray-500">{formatDateTime(entry.createdAt)}</p></div>
        <div className="text-right"><MoneyText amount={entry.amount} sign={ENTRY_DIRECTION[entry.type]} className="font-semibold" />
          <p className="text-xs text-gray-500">Số dư <MoneyText amount={entry.balanceAfter} /></p></div></div>;
    })}</section>)}</div>;
}
