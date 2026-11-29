import { posix } from 'node:path';
import type { Request } from 'express';
import { PUBLIC_PREFIX } from './public-prefix';

const PREFIX_PATTERN = new RegExp(`^/${PUBLIC_PREFIX}(?=/|$)`, 'i');

export function upstreamPath(req: Request): string {
  return req.path.replace(PREFIX_PATTERN, '') || '/';
}

export function normalizePath(path: string): string {
  const lower = path.toLowerCase();
  return lower.length > 1 && lower.endsWith('/') ? lower.slice(0, -1) : lower;
}

export function isTraversal(path: string): boolean {
  return posix.normalize(path) !== path || /%2e/i.test(path);
}
