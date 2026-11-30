import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { accountApi } from '../../api/account/endpoints';
import type { CashOperationDto } from '../../api/account/types';
import { ApiRequestError, type ApiResponse } from '../../api/client';
import { transactionApi } from '../../api/transaction/endpoints';
import type { TransactionDto } from '../../api/transaction/types';
import { session } from '../../auth/session';
import { resumeOperation, submitOperation } from './operation-service';
import { readPendingOperation, type FinancialCommand } from './pending-operation';

vi.mock('../../api/account/endpoints', () => ({ accountApi: { deposit: vi.fn(), withdraw: vi.fn() } }));
vi.mock('../../api/transaction/endpoints', () => ({ transactionApi: { transfer: vi.fn(), billPayment: vi.fn() } }));
vi.mock('../../auth/session', () => ({ session: { getState: vi.fn() } }));

const userId = '00000000-0000-4000-8000-000000000001';
const otherUser = '00000000-0000-4000-8000-000000000002';
const key = '00000000-0000-4000-8000-000000000003';
const accountId = '00000000-0000-4000-8000-000000000004';
const command: FinancialCommand = {
  kind: 'TRANSFER', sourceNumber: '1000000001',
  body: { fromAccountId: accountId, toAccountNumber: '1000000002', amount: 1000, description: 'Test' },
};
const response: ApiResponse<TransactionDto> = {
  status: 201, replayed: false, data: { id: key, kind: 'TRANSFER', status: 'COMPLETED', amount: 1000 } as TransactionDto,
};
function login(id = userId, role: 'CUSTOMER' | 'STAFF' = 'CUSTOMER') {
  vi.mocked(session.getState).mockReturnValue({ status: 'authenticated', user: { id, role } } as ReturnType<typeof session.getState>);
}
beforeEach(() => {
  sessionStorage.clear();
  login();
  vi.mocked(transactionApi.transfer).mockReset().mockResolvedValue(response);
  vi.mocked(transactionApi.billPayment).mockReset().mockResolvedValue(response);
  vi.mocked(accountApi.deposit).mockReset();
  vi.mocked(accountApi.withdraw).mockReset();
});
afterEach(() => { sessionStorage.clear(); });

it('persists the exact command before dispatch and resumes from storage using the same key', async () => {
  vi.mocked(transactionApi.transfer).mockImplementationOnce(async () => {
    expect(readPendingOperation(userId)?.command).toEqual(command);
    throw new Error('Connection lost after commit');
  });
  await expect(submitOperation(command, key)).rejects.toThrow('Connection lost');
  // Reading from storage, rather than dialog state, is the reload recovery path.
  const restored = readPendingOperation(userId)!;
  expect(restored.key).toBe(key);
  vi.mocked(transactionApi.transfer).mockResolvedValue({ ...response, replayed: true });
  expect((await resumeOperation(restored)).replayed).toBe(true);
  expect(transactionApi.transfer).toHaveBeenLastCalledWith(command.body, key);
  expect(readPendingOperation(userId)).toBeNull();
});

it('blocks a new key or modified payload while an earlier result is uncertain', async () => {
  vi.mocked(transactionApi.transfer).mockRejectedValueOnce(new Error('Offline'));
  await expect(submitOperation(command, key)).rejects.toThrow();
  await expect(submitOperation(command, otherUser)).rejects.toThrow('Còn một yêu cầu');
  await expect(submitOperation({ ...command, body: { ...command.body, amount: 2000 } }, key)).rejects.toThrow('Còn một yêu cầu');
  expect(transactionApi.transfer).toHaveBeenCalledTimes(1);
  expect(readPendingOperation(userId)?.command.body.amount).toBe(1000);
});

it('deduplicates simultaneous retries within the tab', async () => {
  let finish!: (value: typeof response) => void;
  vi.mocked(transactionApi.transfer).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  const first = submitOperation(command, key);
  const second = submitOperation(command, key);
  expect(transactionApi.transfer).toHaveBeenCalledTimes(1);
  finish(response);
  expect(await first).toEqual(await second);
});

it.each([401, 403, 408, 409, 429, 500, 503])('retains the original request after HTTP %s', async (status) => {
  vi.mocked(transactionApi.transfer).mockRejectedValueOnce(new ApiRequestError(status, { code: 'SERVICE_UNAVAILABLE', message: 'Failure', requestId: null }));
  await expect(submitOperation(command, key)).rejects.toThrow();
  expect(readPendingOperation(userId)?.key).toBe(key);
});

it.each([400, 422])('clears a definitive validation rejection HTTP %s', async (status) => {
  vi.mocked(transactionApi.transfer).mockRejectedValueOnce(new ApiRequestError(status, { code: 'VALIDATION_ERROR', message: 'Invalid', requestId: null }));
  await expect(submitOperation(command, key)).rejects.toThrow();
  expect(readPendingOperation(userId)).toBeNull();
});

it('does not dispatch when storage is unavailable', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('Quota exceeded'); });
  await expect(submitOperation(command, key)).rejects.toThrow('Không lưu được');
  expect(transactionApi.transfer).not.toHaveBeenCalled();
});

it('does not overwrite a corrupt journal or send a new request', async () => {
  sessionStorage.setItem('minibank.pending-operation.v1.' + userId, '{broken');
  await expect(submitOperation(command, key)).rejects.toThrow('Không đọc được');
  expect(transactionApi.transfer).not.toHaveBeenCalled();
});

it('isolates users and prevents resuming another user’s request', async () => {
  vi.mocked(transactionApi.transfer).mockRejectedValueOnce(new Error('Offline'));
  await expect(submitOperation(command, key)).rejects.toThrow();
  const pending = readPendingOperation(userId)!;
  login(otherUser);
  expect(readPendingOperation(otherUser)).toBeNull();
  await expect(resumeOperation(pending)).rejects.toThrow('người dùng khác');
  expect(transactionApi.transfer).toHaveBeenCalledTimes(1);
  login();
  await resumeOperation(pending);
  expect(readPendingOperation(userId)).toBeNull();
});

it('does not deliver a previous user’s response to the new session', async () => {
  vi.mocked(transactionApi.transfer).mockImplementationOnce(async () => { login(otherUser); return response; });
  await expect(submitOperation(command, key)).rejects.toThrow('phiên trước');
  expect(readPendingOperation(userId)).toBeNull();
});

it('retains the request when the success response is malformed', async () => {
  vi.mocked(transactionApi.transfer).mockResolvedValueOnce({ ...response, data: {} as TransactionDto });
  await expect(submitOperation(command, key)).rejects.toThrow('Phản hồi');
  expect(readPendingOperation(userId)?.key).toBe(key);
});

it.each(['DEPOSIT', 'WITHDRAWAL'] as const)('recovers %s through the matching account API', async (kind) => {
  login(userId, 'STAFF');
  const cash: FinancialCommand = { kind, body: { accountNumber: '1000000001', amount: 1000 } };
  const api = kind === 'DEPOSIT' ? accountApi.deposit : accountApi.withdraw;
  vi.mocked(api).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({ status: 200, replayed: true, data: { id: key, type: kind, amount: 1000 } as CashOperationDto });
  await expect(submitOperation(cash, key)).rejects.toThrow();
  await resumeOperation(readPendingOperation(userId)!);
  expect(api).toHaveBeenLastCalledWith(cash.body, key);
  expect(readPendingOperation(userId)).toBeNull();
});

it('recovers bill payments using the original bill and source account', async () => {
  const bill: FinancialCommand = { kind: 'BILL_PAYMENT', sourceNumber: '1000000001', body: { fromAccountId: accountId, billerCode: 'EVN', billCode: 'TEST1', amount: 1000 } };
  vi.mocked(transactionApi.billPayment).mockRejectedValueOnce(new Error('Offline'));
  await expect(submitOperation(bill, key)).rejects.toThrow();
  await resumeOperation(readPendingOperation(userId)!);
  expect(transactionApi.billPayment).toHaveBeenLastCalledWith(bill.body, key);
});
