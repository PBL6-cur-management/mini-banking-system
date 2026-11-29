import type { AuthenticatedUser } from './authenticated-user';

export const USER_HEADERS = { id: 'x-user-id', role: 'x-user-role', name: 'x-user-name' } as const;

// HTTP headers cannot carry Vietnamese characters, so the name is percent-encoded.
export function userHeaders(user: AuthenticatedUser): Record<string, string> {
  return {
    [USER_HEADERS.id]: user.id,
    [USER_HEADERS.role]: user.role,
    [USER_HEADERS.name]: encodeURIComponent(user.name),
  };
}
