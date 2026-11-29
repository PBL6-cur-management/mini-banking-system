import { HttpStatus } from '@nestjs/common';
import { ErrorCode } from '../../common/error-codes';
import { REQUEST_ID_HEADER } from '../../common/request-id.middleware';

export const INTERNAL_CALL_TIMEOUT_MS = 5_000;

// A stopped compose container's name stops resolving, so a dead peer can surface as a DNS error, not ECONNREFUSED.
const PRE_SEND_ERRORS: ReadonlySet<string> = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN']);

export type CallOutcome<T> =
  | { kind: 'ok'; body: T }
  | { kind: 'rejected'; status: number; code: string } // definite: the peer refused
  | { kind: 'unreachable'; cause: string } // definite: the request never left
  | { kind: 'uncertain'; cause: string }; // may or may not have been executed

export async function postInternal<T>(base: string, path: string, body: unknown, requestId: string | null): Promise<CallOutcome<T>> {
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(INTERNAL_CALL_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') return { kind: 'uncertain', cause: 'timeout' };
    const code = (error as { cause?: { code?: string } }).cause?.code ?? 'UNKNOWN';
    return PRE_SEND_ERRORS.has(code) ? { kind: 'unreachable', cause: code } : { kind: 'uncertain', cause: code };
  }
  if (res.ok) return { kind: 'ok', body: (await res.json()) as T };
  if (res.status >= HttpStatus.INTERNAL_SERVER_ERROR) return { kind: 'uncertain', cause: `http ${res.status}` };
  const code = await (res.json() as Promise<{ code?: string }>).then((b) => b?.code ?? 'UNKNOWN', () => 'UNKNOWN');
  // Account answers a lost re-read race with 409 INTERNAL_ERROR; the work may have committed.
  if (code === ErrorCode.INTERNAL_ERROR) return { kind: 'uncertain', cause: `http ${res.status} ${code}` };
  return { kind: 'rejected', status: res.status, code };
}
