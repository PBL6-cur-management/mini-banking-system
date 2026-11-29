import { HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';

export const transactionNotFound = (): ApiError =>
  new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'Transaction not found' });

export const idempotencyConflict = (): ApiError =>
  new ApiError(HttpStatus.CONFLICT, { code: ErrorCode.IDEMPOTENCY_CONFLICT, message: 'Idempotency-Key was used with a different request' });

// A malformed id is a 404 like any unknown id; ParseUUIDPipe would answer 400 by default.
export const transactionIdPipe = new ParseUUIDPipe({ exceptionFactory: transactionNotFound });
