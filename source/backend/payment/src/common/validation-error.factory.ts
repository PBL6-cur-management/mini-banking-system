import { HttpStatus } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ApiError, type ErrorDetail } from './api-error';
import { ErrorCode } from './error-codes';

export function toValidationError(errors: ValidationError[]): ApiError {
  return new ApiError(HttpStatus.BAD_REQUEST, {
    code: ErrorCode.VALIDATION_ERROR,
    message: 'Invalid request',
    details: errors.flatMap((error) => flatten(error)),
  });
}

function flatten(error: ValidationError, parent?: string): ErrorDetail[] {
  const field = parent ? `${parent}.${error.property}` : error.property;
  const own = Object.values(error.constraints ?? {}).map((message) => ({ field, message }));
  const nested = (error.children ?? []).flatMap((child) => flatten(child, field));
  return [...own, ...nested];
}
