import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiRequestError, NetworkError } from '../api/client';
import { ERROR_CODE } from '../api/error-codes';
import { session } from '../auth/session';

const NETWORK_RETRY_LIMIT = 1;

function logoutIfDisabled(error: unknown) {
  if (error instanceof ApiRequestError && error.code === ERROR_CODE.USER_DISABLED) session.clear();
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => error instanceof NetworkError && count < NETWORK_RETRY_LIMIT,
      refetchOnWindowFocus: false,
    },
  },
  queryCache: new QueryCache({ onError: logoutIfDisabled }),
  mutationCache: new MutationCache({ onError: logoutIfDisabled }),
});
