import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ApiError } from '../api-error';
import { ErrorCode } from '../error-codes';
import { upstreamPath } from '../request-path';
import { type AccessClaims, toAuthenticatedUser } from './authenticated-user';
import { isPublicRoute } from './public-routes';
import { setRequestUser } from './request-user';

const BEARER_PREFIX = 'Bearer ';
const TOKEN_EXPIRED_ERROR = 'TokenExpiredError';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<Request>();
    if (isPublicRoute(req.method, upstreamPath(req))) return true;

    const header = req.header('authorization') ?? '';
    if (!header.startsWith(BEARER_PREFIX)) throw unauthorized('Missing access token');

    let claims: AccessClaims;
    try {
      claims = this.jwt.verify<AccessClaims>(header.slice(BEARER_PREFIX.length));
    } catch (error) {
      if (error instanceof Error && error.name === TOKEN_EXPIRED_ERROR) {
        throw new ApiError(HttpStatus.UNAUTHORIZED, {
          code: ErrorCode.SESSION_EXPIRED,
          message: 'Access token expired',
        });
      }
      throw unauthorized('Invalid access token');
    }
    const user = toAuthenticatedUser(claims);
    if (!user) throw unauthorized('Invalid access token');
    setRequestUser(req, user);
    return true;
  }
}

function unauthorized(message: string): ApiError {
  return new ApiError(HttpStatus.UNAUTHORIZED, { code: ErrorCode.UNAUTHORIZED, message });
}
