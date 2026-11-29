import {
  ExecutionContext,
  HttpStatus,
  SetMetadata,
  UseGuards,
  applyDecorators,
  createParamDecorator,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../api-error';
import { ErrorCode } from '../error-codes';
import { ROLES_KEY, UserContextGuard } from './user-context.guard';
import { Role, UserContext, readUserContext } from './user-context';

/** No roles = any logged-in user. */
export const Auth = (...roles: Role[]) => applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(UserContextGuard));

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): UserContext => {
  const user = readUserContext(ctx.switchToHttp().getRequest<Request>());
  if (!user) {
    throw new ApiError(HttpStatus.UNAUTHORIZED, { code: ErrorCode.UNAUTHORIZED, message: 'Missing user context' });
  }
  return user;
});
