import type { TransactionDto } from '../../api/transaction/types';
import { formatDay, toVnDateKey } from '../../shared/format/date';
import { EmptyState } from '../../shared/ui/EmptyState';
import { Spinner } from '../../shared/ui/Spinner';
import { TransactionRow } from './TransactionRow';

export function TransactionList({ items, loading }: { items?: TransactionDto[]; loading: boolean }) {
  if (loading) return <Spinner />;
  if (!items?.length) return <EmptyState title="Không có giao dịch trong khoảng thời gian này" />;
  return (
    <>
      {groupByVnDay(items).map(([day, rows]) => (
        <section key={day}>
          <h3 className="sticky top-0 bg-surface/95 py-1 text-sm text-gray-500">{formatDay(day)}</h3>
          {rows.map((t) => <TransactionRow key={t.id} transaction={t} />)}
        </section>
      ))}
    </>
  );
}

// Map.groupBy is ES2024; the project compiles against ES2022.
function groupByVnDay(items: TransactionDto[]): [string, TransactionDto[]][] {
  const groups = new Map<string, TransactionDto[]>();
  for (const t of items) {
    const day = toVnDateKey(t.createdAt);
    groups.set(day, [...(groups.get(day) ?? []), t]);
  }
  return [...groups];
}
