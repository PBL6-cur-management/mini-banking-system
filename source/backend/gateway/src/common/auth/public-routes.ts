import { normalizePath } from '../request-path';

const PUBLIC_ROUTES: ReadonlyArray<{ method: string; path: string }> = [
  { method: 'POST', path: '/auth/register' },
  { method: 'POST', path: '/auth/login' },
  { method: 'POST', path: '/auth/refresh' },
];

export function isPublicRoute(method: string, path: string): boolean {
  const normalized = normalizePath(path);
  return PUBLIC_ROUTES.some((route) => route.method === method && route.path === normalized);
}
