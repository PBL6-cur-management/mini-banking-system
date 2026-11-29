import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Pagination } from '../../shared/ui/Pagination';
import { Spinner } from '../../shared/ui/Spinner';
import { accountQueryKey, entriesQueryKey } from './account-queries';
import { AccountSummaryCard } from './AccountSummaryCard';
import { ActiveHolds } from './ActiveHolds';
import { StatementFilter } from './StatementFilter';
import { StatementList } from './StatementList';
import { readRange, STATEMENT_PAGE_SIZE, toParams, withPage } from './statement-range';

export function AccountDetailView({ accountId, mode, actions, operation }: { accountId: string; mode: 'customer' | 'staff'; actions?: ReactNode; operation?: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const range = readRange(params);
  const requestedPage = Number(params.get('page') ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const query = { from: range.from, to: range.to, page };
  const account = useQuery({ queryKey: accountQueryKey(accountId), queryFn: () => accountApi.get(accountId) });
  const entries = useQuery({ queryKey: entriesQueryKey(accountId, query), queryFn: () => accountApi.entries(accountId, query), placeholderData: keepPreviousData,
    enabled: account.isSuccess });
  if (account.isPending) return <Spinner />;
  if (account.isError) return <ErrorState error={account.error} onRetry={() => void account.refetch()} />;
  const ledger = <section className="min-w-0"><h2 className="text-lg font-semibold">Lịch sử giao dịch</h2>
      <StatementFilter value={range} onChange={(next) => setParams(toParams(next))} /><StatementList query={entries} />
      <Pagination page={page} pageSize={entries.data?.pageSize ?? STATEMENT_PAGE_SIZE} total={entries.data?.total ?? 0}
        onChange={(next) => setParams((previous) => withPage(previous, next))} /></section>;
  return <div className="space-y-6"><AccountSummaryCard account={account.data} showOwner={mode === 'staff'}
    actions={mode === 'customer' && account.data.status === 'ACTIVE' ? actions : undefined} />
    <ActiveHolds holds={account.data.activeHolds} />
    {operation ? <div className="grid items-start gap-7 xl:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]"><div className="min-w-0">{operation}</div>{ledger}</div> : ledger}
    {mode === 'staff' && actions && account.data.status !== 'CLOSED' && <details className="no-print border-t border-gray-200 pt-4"><summary className="cursor-pointer text-sm font-medium text-gray-600">Quản lý trạng thái tài khoản</summary><div className="mt-4">{actions}</div></details>}
  </div>;
}
