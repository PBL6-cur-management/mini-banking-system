import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { JsonLogger, logContext } from './json-logger';
export const REQUEST_ID_HEADER = 'x-request-id';
const logger = new JsonLogger();
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header(REQUEST_ID_HEADER);
  const id = supplied && /^[a-zA-Z0-9._-]{1,128}$/.test(supplied) ? supplied : randomUUID();
  req.headers[REQUEST_ID_HEADER] = id;
  res.setHeader(REQUEST_ID_HEADER, id);
  const started = Date.now();
  res.on('finish', () =>
    logger.log({
      message: 'HTTP request',
      requestId: id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - started,
    }),
  );
  logContext.run({ requestId: id }, next);
}
