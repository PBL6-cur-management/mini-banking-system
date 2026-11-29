import { randomUUID } from 'node:crypto';
import { logContext, StructuredLogger } from './structured-logger';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';
const logger = new StructuredLogger('payment-service');

export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = req.header(REQUEST_ID_HEADER) || randomUUID();
  req.headers[REQUEST_ID_HEADER] = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  const started = Date.now();
  res.on('finish', () => {
    const body = req.body as { transactionId?: unknown } | undefined;
    const pathId = /^\/internal\/payments\/([^/]+)\/resolve$/.exec(req.path)?.[1];
    const transactionId = typeof body?.transactionId === 'string' ? body.transactionId : pathId;
    logger.log({
      requestId: id,
      ...(transactionId ? { transactionId } : {}),
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - started,
    });
  });
  logContext.run({ requestId: id }, next);
}
