import { useQuery } from '@tanstack/react-query';
import { useRef } from 'react';
import { transactionApi } from '../../api/transaction/endpoints';
import { isFinalStatus } from '../../shared/labels/transaction-labels';

export const TRANSACTIONS_QUERY_KEY = ['transactions'] as const;
export const transactionQueryKey = (id: string) => ['transactions', id] as const;
export const TXN_POLL_INTERVAL_MS = 2_000;
export const TXN_POLL_MAX_MS = 120_000;

/** Polls while the transaction is not final, for at most TXN_POLL_MAX_MS. */
export function useTransaction(id: string) {
  const startedAt = useRef(Date.now());
  const query = useQuery({
    queryKey: transactionQueryKey(id),
    queryFn: () => transactionApi.get(id),
    refetchInterval: (q) => {
      const t = q.state.data;
      if (!t || isFinalStatus(t.status)) return false;
      return Date.now() - startedAt.current < TXN_POLL_MAX_MS ? TXN_POLL_INTERVAL_MS : false;
    },
  });
  const pollingGaveUp = !!query.data && !isFinalStatus(query.data.status)
    && Date.now() - startedAt.current >= TXN_POLL_MAX_MS;
  return { ...query, pollingGaveUp };
}
