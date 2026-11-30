import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import type { TransactionsQuery, TxnKind, TxnStatus } from '../../api/transaction/types';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Pagination } from '../../shared/ui/Pagination';
import { StatementFilter } from '../accounts/StatementFilter';
import { readRange, toParams, withPage } from '../accounts/statement-range';
import { isFinalStatus } from '../../shared/labels/transaction-labels';
import { TransactionFilters } from './TransactionFilters';
import { TransactionList } from './TransactionList';
import { TXN_POLL_INTERVAL_MS, TRANSACTIONS_QUERY_KEY } from './transaction-queries';

const FILTER_PARAMS = ['kind', 'status'] as const;
const DEFAULT_PAGE_SIZE = 20;

export function TransactionsPage() {
  const [params, setParams] = useSearchParams();
  const range = readRange(params);
  const requestedPage = Number(params.get('page') ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const query: TransactionsQuery = {
    kind: (params.get('kind') as TxnKind | null) ?? undefined,
    status: (params.get('status') as TxnStatus | null) ?? undefined,
    from: range.from, to: range.to, page,
  };
  const list = useQuery({
    queryKey: [...TRANSACTIONS_QUERY_KEY, query],
    queryFn: () => transactionApi.list(query),
    placeholderData: keepPreviousData,
    refetchInterval: (q) => (
      (query.status && !isFinalStatus(query.status))
      || q.state.data?.items.some((transaction) => !isFinalStatus(transaction.status))
    ) ? TXN_POLL_INTERVAL_MS : false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  // A range change keeps the chips and drops the page (toParams omits it).
  const updateRange = (next: URLSearchParams) => {
    for (const key of FILTER_PARAMS) {
      const current = params.get(key);
      if (!next.has(key) && current) next.set(key, current);
    }
    setParams(next);
  };

  return (
    <>
      <PageHeader title="Lịch sử giao dịch" />
      <TransactionFilters kind={query.kind} status={query.status} onChange={(key, value) => {
        const next = new URLSearchParams(params);
        next.delete('page');
        if (value) next.set(key, value); else next.delete(key);
        setParams(next);
      }} />
      <StatementFilter value={range} onChange={(r) => updateRange(toParams(r))} />
      {list.isError
        ? <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        : <TransactionList items={list.data?.items} loading={list.isPending} />}
      <Pagination page={page} pageSize={list.data?.pageSize ?? DEFAULT_PAGE_SIZE} total={list.data?.total ?? 0}
        onChange={(p) => setParams((prev) => withPage(prev, p))} />
    </>
  );
}
