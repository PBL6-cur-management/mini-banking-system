import type { EntriesQuery } from '../../api/account/types';

export const ACCOUNTS_QUERY_KEY = ['accounts'] as const;
export const accountQueryKey = (id: string) => ['account', id] as const;
export const entriesQueryKey = (id: string, query: EntriesQuery) => ['account', id, 'entries', query] as const;
