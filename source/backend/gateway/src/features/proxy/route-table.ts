import { config } from '../../config';
import { normalizePath } from '../../common/request-path';

export const UPSTREAM_TIMEOUT_MS = 5_000;
export const LONG_UPSTREAM_TIMEOUT_MS = 15_000;

export interface UpstreamRoute {
  prefix: string;
  target: string;
  timeoutMs: number;
}

const { identity, account, transaction, payment, report } = config.upstream;

export const ROUTES: readonly UpstreamRoute[] = [
  { prefix: '/reports/transactions/export', target: report, timeoutMs: LONG_UPSTREAM_TIMEOUT_MS },
  { prefix: '/transactions', target: transaction, timeoutMs: LONG_UPSTREAM_TIMEOUT_MS },
  { prefix: '/auth', target: identity, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/users', target: identity, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/accounts', target: account, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/beneficiaries', target: account, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/billers', target: payment, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/bills', target: payment, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/saved-bills', target: payment, timeoutMs: UPSTREAM_TIMEOUT_MS },
  { prefix: '/reports', target: report, timeoutMs: UPSTREAM_TIMEOUT_MS },
].sort((first, second) => second.prefix.length - first.prefix.length);

export function matchRoute(path: string): UpstreamRoute | null {
  const normalized = normalizePath(path);
  return ROUTES.find((route) => normalized === route.prefix || normalized.startsWith(`${route.prefix}/`)) ?? null;
}
