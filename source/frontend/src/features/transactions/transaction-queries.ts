import { useQuery } from '@tanstack/react-query';
import { transactionApi } from '../../api/transaction/endpoints';
import { isFinalStatus } from '../../shared/labels/transaction-labels';

export const TRANSACTIONS_QUERY_KEY = ['transactions'] as const;
export const transactionQueryKey = (id: string) => ['transactions', id] as const;
export const TXN_POLL_INTERVAL_MS = 2_000;

/** Keep observing unresolved transactions while the page is visible. */
export function useTransaction(id: string) {
  return useQuery({
    queryKey: transactionQueryKey(id),
    queryFn: () => transactionApi.get(id),
    refetchInterval: (q) => q.state.data && !isFinalStatus(q.state.data.status)
      ? TXN_POLL_INTERVAL_MS : false,
    refetchOnReconnect: true,
    refetchOnWindowFocus: true,
  });
}
