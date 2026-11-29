import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';

export const accountNotFound = () =>
  new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.ACCOUNT_NOT_FOUND, message: 'Account not found' });
export const unprocessable = (code: ErrorCode, message: string) =>
  new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, { code, message });
