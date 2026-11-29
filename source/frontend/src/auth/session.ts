import { ApiRequestError, apiRequest } from '../api/client';
import type { TokenPairDto, UserDto } from '../api/identity/types';

const REFRESH_TOKEN_STORAGE_KEY = 'minibank.refreshToken';

export type SessionStatus = 'restoring' | 'authenticated' | 'anonymous';

export interface SessionState {
  status: SessionStatus;
  user: UserDto | null;
}

let accessToken: string | null = null;
let state: SessionState = {
  status: localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY) ? 'restoring' : 'anonymous',
  user: null,
};
let inflight: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

function emit(next: SessionState) {
  state = next;
  listeners.forEach((l) => l());
}

export const session = {
  getState: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  getAccessToken: () => accessToken,

  setPair(pair: TokenPairDto) {
    accessToken = pair.accessToken;
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, pair.refreshToken);
    emit({ status: 'authenticated', user: pair.user });
  },
  setUser(user: UserDto) {
    emit({ ...state, user });
  },
  getRefreshToken: () => localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY),

  clear() {
    accessToken = null;
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    emit({ status: 'anonymous', user: null });
  },

  /** Single-flight: concurrent 401s and StrictMode's double effect share one rotation. */
  refreshOnce(): Promise<boolean> {
    inflight ??= doRefresh().finally(() => {
      inflight = null;
    });
    return inflight;
  },
};

async function doRefresh(): Promise<boolean> {
  const refreshToken = session.getRefreshToken();
  if (!refreshToken) {
    session.clear();
    return false;
  }
  try {
    const { data } = await apiRequest<TokenPairDto>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    });
    session.setPair(data);
    return true;
  } catch (error) {
    if (error instanceof ApiRequestError) session.clear(); // SESSION_EXPIRED, UNAUTHORIZED, USER_DISABLED
    else if (state.status === 'restoring') emit({ status: 'anonymous', user: null }); // offline at startup: keep the stored token
    return false;
  }
}
