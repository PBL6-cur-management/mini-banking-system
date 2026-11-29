import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logContext, StructuredLogger } from './structured-logger';

export const REQUEST_ID_HEADER = 'x-request-id';
const logger = new StructuredLogger('transaction-service');

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header(REQUEST_ID_HEADER);
  const id = supplied && /^[a-zA-Z0-9._-]{1,128}$/.test(supplied) ? supplied : randomUUID();
  req.headers[REQUEST_ID_HEADER] = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  const started = Date.now();
  const context: { requestId: string; transactionId?: string } = { requestId: id };
  const sendJson = res.json.bind(res);
  res.json = (body: unknown) => {
    if (body && typeof body === 'object' && 'kind' in body && 'id' in body && typeof body.id === 'string') {
      context.transactionId = body.id;
    }
    if (body && typeof body === 'object' && 'transactionId' in body && typeof body.transactionId === 'string') {
      context.transactionId = body.transactionId;
    }
    if (context.transactionId) res.setHeader('X-Transaction-Id', context.transactionId);
    return sendJson(body);
  };
  res.on('finish', () => {
    const transactionId = context.transactionId ?? res.getHeader('x-transaction-id') ?? req.body?.transactionId ?? req.params?.transactionId;
    logger.log({ message: 'HTTP request', requestId: id, ...(transactionId ? { transactionId } : {}),
      method: req.method, path: req.path, status: res.statusCode, durationMs: Date.now() - started });
  });
  logContext.run(context, next);
}
