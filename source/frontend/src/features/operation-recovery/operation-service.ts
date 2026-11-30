import { accountApi } from '../../api/account/endpoints';
import type { CashOperationDto } from '../../api/account/types';
import { ApiRequestError, type ApiResponse } from '../../api/client';
import { transactionApi } from '../../api/transaction/endpoints';
import type { TransactionDto } from '../../api/transaction/types';
import { session } from '../../auth/session';
import { UserActionError } from '../../shared/errors/UserActionError';
import {
  clearPendingOperation, normalizeCommand, notifyOperationChange, readPendingOperation, writePendingOperation,
  type FinancialCommand, type PendingOperation,
} from './pending-operation';

type TransferCommand = Extract<FinancialCommand, { kind: 'TRANSFER' | 'BILL_PAYMENT' }>;
type CashCommand = Extract<FinancialCommand, { kind: 'DEPOSIT' | 'WITHDRAWAL' }>;
export type OperationResponse = ApiResponse<TransactionDto | CashOperationDto>;
const inflight = new Map<string, Promise<OperationResponse>>();
export const operationIsSending = (userId: string) => inflight.has(userId);

export function submitOperation(command: TransferCommand, key: string): Promise<ApiResponse<TransactionDto>>;
export function submitOperation(command: CashCommand, key: string): Promise<ApiResponse<CashOperationDto>>;
export function submitOperation(command: FinancialCommand, key: string): Promise<OperationResponse>;
export async function submitOperation(command: FinancialCommand, key: string): Promise<OperationResponse> {
  try { command = normalizeCommand(command); }
  catch { throw new UserActionError('Nội dung yêu cầu không hợp lệ. Hãy kiểm tra lại trước khi xác nhận.'); }
  const user = session.getState().user;
  if (!user) throw new UserActionError('Vui lòng đăng nhập lại để tiếp tục yêu cầu.');
  const cash = command.kind === 'DEPOSIT' || command.kind === 'WITHDRAWAL';
  if ((cash && user.role !== 'STAFF') || (!cash && user.role !== 'CUSTOMER')) {
    throw new UserActionError('Vai trò hiện tại không thể tiếp tục yêu cầu này.');
  }
  const existing = readPendingOperation(user.id);
  if (existing && (existing.key !== key || JSON.stringify(existing.command) !== JSON.stringify(command))) {
    throw new UserActionError('Còn một yêu cầu chưa rõ kết quả trong tab này. Đóng hộp xác nhận và tiếp tục yêu cầu đang lưu trước khi tạo giao dịch mới.');
  }
  const current = inflight.get(user.id);
  if (current) return current;

  const operation: PendingOperation = existing ?? {
    version: 1, userId: user.id, key, command, createdAt: new Date().toISOString(),
  };
  // Persist before any network request. Do not silently proceed when storage fails.
  writePendingOperation(operation);
  const promise = send(operation).finally(() => {
    inflight.delete(user.id);
    notifyOperationChange();
  });
  inflight.set(user.id, promise);
  notifyOperationChange();
  return promise;
}

async function send(operation: PendingOperation): Promise<OperationResponse> {
  const { command, key } = operation;
  try {
    let response: OperationResponse;
    switch (command.kind) {
      case 'TRANSFER': response = await transactionApi.transfer(command.body, key); break;
      case 'BILL_PAYMENT': response = await transactionApi.billPayment(command.body, key); break;
      case 'DEPOSIT': response = await accountApi.deposit(command.body, key); break;
      case 'WITHDRAWAL': response = await accountApi.withdraw(command.body, key); break;
    }
    if (!response.data?.id || !Number.isSafeInteger(response.data.amount)
      || response.data.amount !== command.body.amount
      || ('sourceNumber' in command
        ? !('status' in response.data) || !['PENDING', 'FUNDS_HELD', 'PAYMENT_CONFIRMED', 'COMPENSATING', 'COMPLETED', 'FAILED'].includes(response.data.status)
        : !('type' in response.data) || response.data.type !== command.kind)) {
      throw new UserActionError('Phản hồi chưa xác nhận được kết quả. Yêu cầu cũ được giữ lại để tiếp tục kiểm tra an toàn.');
    }
    clearPendingOperation(operation);
    if (session.getState().user?.id !== operation.userId) {
      throw new UserActionError('Đã nhận kết quả cho phiên trước. Đăng nhập đúng người dùng để xem lịch sử.');
    }
    return response;
  } catch (error) {
    // Authentication, conflicts, timeouts, 5xx and malformed responses cannot prove
    // that an earlier attempt did not commit. Keep the original command and key.
    if (error instanceof ApiRequestError && [400, 422].includes(error.status)) {
      clearPendingOperation(operation);
    }
    throw error;
  }
}

export async function resumeOperation(operation: PendingOperation): Promise<OperationResponse> {
  if (session.getState().user?.id !== operation.userId) {
    throw new UserActionError('Yêu cầu thuộc phiên người dùng khác. Vui lòng đăng nhập đúng người dùng.');
  }
  if (readPendingOperation(operation.userId)?.key !== operation.key) {
    throw new UserActionError('Yêu cầu đã được xử lý. Hãy kiểm tra lịch sử giao dịch.');
  }
  return submitOperation(operation.command, operation.key);
}
