import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { AccountStatus } from '../../domain/enums/account-status.enum';
import { accountNotFound, unprocessable } from './account-errors';
import { AccountRow } from './account.mapper';

export function explainDebitFailure(row: AccountRow | undefined, amount: number): ApiError {
  if (!row) return accountNotFound();
  if (row.status === AccountStatus.CLOSED) return unprocessable(ErrorCode.ACCOUNT_CLOSED, 'Account is closed');
  if (row.status === AccountStatus.FROZEN) return unprocessable(ErrorCode.ACCOUNT_FROZEN, 'Account is frozen');
  if (row.available_balance < amount) return unprocessable(ErrorCode.INSUFFICIENT_FUNDS, 'Insufficient available balance');
  return new ApiError(HttpStatus.CONFLICT, { code: ErrorCode.INTERNAL_ERROR, message: 'Concurrent update, retry' });
}

export function explainCloseFailure(row: AccountRow | undefined): ApiError {
  if (!row) return accountNotFound();
  if (row.status === AccountStatus.CLOSED) return unprocessable(ErrorCode.ACCOUNT_CLOSED, 'Account is already closed');
  if (row.status === AccountStatus.FROZEN) return unprocessable(ErrorCode.ACCOUNT_FROZEN, 'Account is frozen');
  return unprocessable(ErrorCode.ACCOUNT_NOT_EMPTY, 'Balance must be zero and no pending holds');
}

export function assertCanDebit(row: AccountRow, amount: number): void {
  if (row.status !== AccountStatus.ACTIVE || row.available_balance < amount) throw explainDebitFailure(row, amount);
}

export function assertCanCredit(row: AccountRow): void {
  if (row.status !== AccountStatus.ACTIVE) throw explainDebitFailure(row, 0);
}
