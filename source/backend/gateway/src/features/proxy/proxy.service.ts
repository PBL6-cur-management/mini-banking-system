import type { Socket } from 'node:net';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { ApiError } from '../../common/api-error';
import { getRequestUser } from '../../common/auth/request-user';
import { USER_HEADERS, userHeaders } from '../../common/auth/user-headers';
import { ErrorCode } from '../../common/error-codes';
import { PUBLIC_PREFIX } from '../../common/public-prefix';
import { REQUEST_ID_HEADER } from '../../common/request-id.middleware';
import { isTraversal, upstreamPath } from '../../common/request-path';
import { CircuitBreakerService, type BreakerSnapshot, type ServiceKey } from '../ops/circuit-breaker.service';
import { matchRoute, ROUTES, type UpstreamRoute } from './route-table';

const INTERNAL_SEGMENT = '/internal/';

@Injectable()
export class ProxyService {
  private readonly logger = new Logger(ProxyService.name);
  private readonly admissions = new WeakMap<Request, { service: ServiceKey; snapshot: BreakerSnapshot }>();
  private readonly handlers = new Map<UpstreamRoute, RequestHandler>(
    ROUTES.map((route) => [route, this.createHandler(route)]),
  );

  constructor(private readonly circuitBreaker: CircuitBreakerService) {}

  forward(req: Request, res: Response, next: NextFunction): void {
    const path = upstreamPath(req);
    const route = matchRoute(path);
    if (!route || isTraversal(path) || `${path.toLowerCase()}/`.includes(INTERNAL_SEGMENT)) {
      throw new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'Route not found' });
    }
    const key = this.circuitBreaker.serviceKeyForTarget(route.target);
    if (key && !this.circuitBreaker.canRequest(key)) {
      res.setHeader('Retry-After', '10');
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Upstream service unavailable (circuit open)',
        requestId: req.header(REQUEST_ID_HEADER) ?? null,
      });
      return;
    }
    if (key) this.admissions.set(req, { service: key, snapshot: this.circuitBreaker.getSnapshot(key) });
    void this.handlers.get(route)!(req, res, next);
  }

  private createHandler(route: UpstreamRoute): RequestHandler {
    return createProxyMiddleware<Request, Response>({
      target: route.target,
      changeOrigin: true,
      proxyTimeout: route.timeoutMs,
      pathRewrite: (path) => path.replace(new RegExp(`^/${PUBLIC_PREFIX}`, 'i'), ''),
      on: {
        proxyReq: (proxyReq, req) => {
          Object.values(USER_HEADERS).forEach((header) => proxyReq.removeHeader(header));
          const user = getRequestUser(req);
          if (user) {
            Object.entries(userHeaders(user)).forEach(([header, value]) => proxyReq.setHeader(header, value));
          }
        },
        proxyRes: (proxyRes, req) => {
          this.recordOutcome(req, (proxyRes.statusCode ?? 200) >= 500 ? `HTTP ${proxyRes.statusCode}` : null);
        },
        error: (error, req, res) => {
          this.recordOutcome(req, error.message);
          this.replyUnavailable(error, req, res, route);
        },
      },
    });
  }

  private recordOutcome(req: Request, reason: string | null): void {
    const admission = this.admissions.get(req);
    if (!admission) return;
    this.admissions.delete(req);
    const current = this.circuitBreaker.getSnapshot(admission.service);
    // Only the admitted probe may settle HALF_OPEN; ignore late results from an earlier state.
    if (current.state !== admission.snapshot.state || current.openedAt !== admission.snapshot.openedAt) return;
    if (reason === null) this.circuitBreaker.recordSuccess(admission.service);
    else this.circuitBreaker.recordFailure(admission.service, reason);
  }

  private replyUnavailable(error: Error, req: Request, res: Response | Socket, route: UpstreamRoute): void {
    this.logger.warn(`Upstream ${route.target} failed: ${(error as NodeJS.ErrnoException).code ?? error.message}`);
    if (!('writeHead' in res)) return;
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.setHeader('Retry-After', '5');
    res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
      code: ErrorCode.SERVICE_UNAVAILABLE,
      message: 'Upstream service unavailable',
      requestId: req.header(REQUEST_ID_HEADER) ?? null,
    });
  }
}
