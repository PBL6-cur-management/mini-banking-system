import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError } from '../api-error';
import { ErrorCode } from '../error-codes';
import { Role, readUserContext } from './user-context';

export const ROLES_KEY = 'roles';

@Injectable()
export class UserContextGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const user = readUserContext(ctx.switchToHttp().getRequest<Request>());
    if (!user) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, { code: ErrorCode.UNAUTHORIZED, message: 'Missing user context' });
    }
    const allowed = this.reflector.get<Role[] | undefined>(ROLES_KEY, ctx.getHandler()) ?? [];
    if (allowed.length > 0 && !allowed.includes(user.role)) {
      throw new ApiError(HttpStatus.FORBIDDEN, { code: ErrorCode.FORBIDDEN, message: 'Role not allowed' });
    }
    return true;
  }
}
