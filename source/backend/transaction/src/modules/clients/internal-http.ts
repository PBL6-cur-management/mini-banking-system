import { HttpStatus } from '@nestjs/common';
import * as http from 'node:http';
import * as https from 'node:https';
import { ErrorCode } from '../../common/error-codes';
import { REQUEST_ID_HEADER } from '../../common/request-id.middleware';

export const INTERNAL_CALL_TIMEOUT_MS = 5_000;

export type CallOutcome<T> =
  | { kind: 'ok'; body: T }
  | { kind: 'rejected'; status: number; code: string } // definite: the peer refused
  | { kind: 'unreachable'; cause: string } // definite: the request never left
  | { kind: 'uncertain'; cause: string }; // may or may not have been executed

export async function postInternal<T>(base: string, path: string, body: unknown, requestId: string | null): Promise<CallOutcome<T>> {
  return new Promise((resolve) => {
    let connected = false;
    let settled = false;
    let req: http.ClientRequest | undefined;
    const finish = (outcome: CallOutcome<T>) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      req?.destroy();
      resolve(outcome);
    };
    const failed = (cause: string) => finish({ kind: connected ? 'uncertain' : 'unreachable', cause });
    // Includes DNS, connection, headers and the entire response body; socket inactivity is not a total deadline.
    const deadline = setTimeout(() => failed('timeout'), INTERNAL_CALL_TIMEOUT_MS);
    try {
      const url = new URL(`${base}${path}`);
      const payload = body === undefined ? undefined : JSON.stringify(body);
      req = (url.protocol === 'https:' ? https : http).request(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}) },
        // Avoid pooled sockets: every request has its own observable connection boundary.
        agent: false,
      });
      req.on('socket', (socket) => {
        // Queued writes/ClientRequest.finish do not prove a connection exists. Before connect no HTTP bytes
        // can reach the peer, even when Docker DNS outlives our deadline. Once connected, be conservative:
        // errors/timeouts stay uncertain even if we did not observe the request finish or a response.
        if (!socket.connecting) connected = true;
        else socket.once('connect', () => { connected = true; });
      });
      req.on('error', (error: NodeJS.ErrnoException) => failed(error.code ?? 'UNKNOWN'));
      req.on('response', (res) => {
        const status = res.statusCode ?? HttpStatus.INTERNAL_SERVER_ERROR;
        // Only a final 4xx is a definite rejection. Never follow a redirect of a possibly committed POST.
        if (status < 200 || (status >= 300 && status < 400) || status >= HttpStatus.INTERNAL_SERVER_ERROR) {
          finish({ kind: 'uncertain', cause: `http ${status}` });
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('error', (error: NodeJS.ErrnoException) => failed(error.code ?? 'response error'));
        res.on('aborted', () => failed('response aborted'));
        res.on('end', () => {
          let parsed: unknown;
          try {
            parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch {
            if (status >= 200 && status < 300) {
              finish({ kind: 'uncertain', cause: 'invalid JSON response' });
              return;
            }
          }
          if (status >= 200 && status < 300) {
            finish({ kind: 'ok', body: parsed as T });
            return;
          }
          const code = parsed && typeof parsed === 'object' && 'code' in parsed && typeof parsed.code === 'string'
            ? parsed.code : 'UNKNOWN';
          // Account answers a lost re-read race with 409 INTERNAL_ERROR; the work may have committed.
          if (code === ErrorCode.INTERNAL_ERROR) finish({ kind: 'uncertain', cause: `http ${status} ${code}` });
          else finish({ kind: 'rejected', status, code });
        });
      });
      req.end(payload);
    } catch (error) {
      failed((error as NodeJS.ErrnoException).code ?? 'UNKNOWN');
    }
  });
}
