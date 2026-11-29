import { createParamDecorator, ExecutionContext, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from './api-error';
import { ErrorCode } from './error-codes';

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
export const IDEMPOTENT_REPLAYED_HEADER = 'Idempotent-Replayed';
export const IDEMPOTENCY_KEY_MAX_LENGTH = 64;

export const IdempotencyKey = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  const key = context.switchToHttp().getRequest<Request>().header(IDEMPOTENCY_KEY_HEADER)?.trim();
  if (!key || key.length > IDEMPOTENCY_KEY_MAX_LENGTH) {
    throw new ApiError(HttpStatus.BAD_REQUEST, { code: ErrorCode.VALIDATION_ERROR,
      message: `Idempotency-Key header (1-${IDEMPOTENCY_KEY_MAX_LENGTH} chars) is required` });
  }
  return key;
});
