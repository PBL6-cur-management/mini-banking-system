import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { Card } from '../../shared/ui/Card';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Pagination } from '../../shared/ui/Pagination';
import { Spinner } from '../../shared/ui/Spinner';
import { accountQueryKey, entriesQueryKey } from './account-queries';
import { AccountSummaryCard } from './AccountSummaryCard';
import { ActiveHolds } from './ActiveHolds';
import { StatementFilter } from './StatementFilter';
import { StatementList } from './StatementList';
import { readRange, STATEMENT_PAGE_SIZE, toParams, withPage } from './statement-range';

export function AccountDetailView({ accountId, mode, actions }: { accountId: string; mode: 'customer' | 'staff'; actions?: ReactNode }) {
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
  return <div className="space-y-5"><AccountSummaryCard account={account.data} showOwner={mode === 'staff'}
    actions={mode === 'customer' && account.data.status !== 'ACTIVE' ? undefined : actions} />
    <ActiveHolds holds={account.data.activeHolds} /><Card><h2 className="text-lg font-semibold">Lịch sử giao dịch</h2>
      <StatementFilter value={range} onChange={(next) => setParams(toParams(next))} /><StatementList query={entries} />
      <Pagination page={page} pageSize={entries.data?.pageSize ?? STATEMENT_PAGE_SIZE} total={entries.data?.total ?? 0}
        onChange={(next) => setParams((previous) => withPage(previous, next))} /></Card></div>;
}
