import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { MAX_AMOUNT, MIN_AMOUNT } from './transaction.constants';

export function assertAmountWithinLimits(amount: number): void {
  if (amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    const message = `Amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT}`;
    throw new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, {
      code: ErrorCode.LIMIT_EXCEEDED,
      message,
      details: [{ field: 'amount', message }],
    });
  }
}
