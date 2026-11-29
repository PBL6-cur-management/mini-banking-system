import type { TransactionDto, TransactionsQuery, TxnKind, TxnStatus } from '../../api/transaction/types';
import { isFinalStatus } from '../../shared/labels/transaction-labels';

export const MONITOR_REFRESH_MS = 10_000;
// Matches the recovery job's stuck threshold on the server.
export const STUCK_HINT_MS = 60_000;
export const MONITOR_PARAMS = ['id', 'userId', 'kind', 'status', 'from', 'to', 'page'] as const;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isStuck = (t: TransactionDto, now = Date.now()) =>
  !isFinalStatus(t.status) && now - new Date(t.updatedAt).getTime() > STUCK_HINT_MS;

export function readMonitorQuery(params: URLSearchParams): TransactionsQuery & { page: number } {
  const requestedPage = Number(params.get('page') ?? 1);
  return {
    id: params.get('id') ?? undefined,
    userId: params.get('userId') ?? undefined,
    kind: (params.get('kind') as TxnKind | null) ?? undefined,
    status: (params.get('status') as TxnStatus | null) ?? undefined,
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    page: Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1,
  };
}

/** Filter changes always land on page 1, so the page is not carried over. */
export function toMonitorParams(query: TransactionsQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of MONITOR_PARAMS) {
    const value = query[key];
    if (value !== undefined && value !== '' && key !== 'page') params.set(key, String(value));
  }
  return params;
}
