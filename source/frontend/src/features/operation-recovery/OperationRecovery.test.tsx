import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { transactionApi } from '../../api/transaction/endpoints';
import type { TransactionDto } from '../../api/transaction/types';
import { accountApi } from '../../api/account/endpoints';
import type { CashOperationDto } from '../../api/account/types';
import { session } from '../../auth/session';
import { useSession } from '../../auth/useSession';
import { useOnlineStatus } from '../../shared/network/useOnlineStatus';
import { OperationRecovery } from './OperationRecovery';
import { readPendingOperation, writePendingOperation, type PendingOperation } from './pending-operation';

vi.mock('../../api/transaction/endpoints', () => ({ transactionApi: { transfer: vi.fn() } }));
vi.mock('../../api/account/endpoints', () => ({ accountApi: { deposit: vi.fn(), withdraw: vi.fn() } }));
vi.mock('../../auth/session', () => ({ session: { getState: vi.fn() } }));
vi.mock('../../auth/useSession', () => ({ useSession: vi.fn() }));
vi.mock('../../shared/network/useOnlineStatus', () => ({ useOnlineStatus: vi.fn() }));
const operation: PendingOperation = {
  version: 1, userId: '00000000-0000-4000-8000-000000000001', key: '00000000-0000-4000-8000-000000000002',
  createdAt: '2026-11-30T00:00:00Z', command: { kind: 'TRANSFER', sourceNumber: '1000000001',
    body: { fromAccountId: '00000000-0000-4000-8000-000000000003', toAccountNumber: '1000000002', amount: 1000 } },
};
let client: QueryClient;
beforeEach(() => {
  sessionStorage.clear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const state = { status: 'authenticated', user: { id: operation.userId, role: 'CUSTOMER' } } as ReturnType<typeof useSession>;
  vi.mocked(useSession).mockReturnValue(state);
  vi.mocked(session.getState).mockReturnValue(state);
  vi.mocked(useOnlineStatus).mockReturnValue(true);
  vi.mocked(transactionApi.transfer).mockReset().mockResolvedValue({ status: 201, replayed: true,
    data: { id: operation.key, status: 'COMPLETED', amount: 1000 } as TransactionDto });
  writePendingOperation(operation);
});
afterEach(() => { cleanup(); client.clear(); sessionStorage.clear(); });
function Location() { return <output aria-label="Current route">{useLocation().pathname}</output>; }
function setup() {
  return render(<QueryClientProvider client={client}><MemoryRouter>
    <OperationRecovery /><Location />
  </MemoryRouter></QueryClientProvider>);
}

it('restores the visible request on remount without automatically sending money', () => {
  const first = setup();
  expect(screen.getByText('Yêu cầu chưa rõ kết quả')).toBeTruthy();
  first.unmount();
  setup();
  expect(screen.getByText('Đến tài khoản 1000000002')).toBeTruthy();
  expect(transactionApi.transfer).not.toHaveBeenCalled();
});

it('only resumes on explicit action and opens the existing transaction result', async () => {
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục yêu cầu đã xác nhận' }));
  await waitFor(() => expect(screen.getByLabelText('Current route').textContent).toBe(`/transactions/${operation.key}/result`));
  expect(transactionApi.transfer).toHaveBeenCalledWith(operation.command.body, operation.key);
  expect(readPendingOperation(operation.userId)).toBeNull();
});

it('disables continuation offline and preserves the saved request', () => {
  vi.mocked(useOnlineStatus).mockReturnValue(false);
  setup();
  expect((screen.getByRole('button', { name: 'Tiếp tục yêu cầu đã xác nhận' }) as HTMLButtonElement).disabled).toBe(true);
  expect(transactionApi.transfer).not.toHaveBeenCalled();
  expect(readPendingOperation(operation.userId)?.key).toBe(operation.key);
});

it('never displays another user’s pending request', () => {
  vi.mocked(useSession).mockReturnValue({ status: 'authenticated', user: { id: '00000000-0000-4000-8000-000000000099', role: 'CUSTOMER' } } as ReturnType<typeof useSession>);
  setup();
  expect(screen.queryByText('Yêu cầu chưa rõ kết quả')).toBeNull();
  expect(transactionApi.transfer).not.toHaveBeenCalled();
});

it('prioritizes a new uncertain cash operation over an older recovered receipt', async () => {
  const staffState = { status: 'authenticated', user: { id: operation.userId, role: 'STAFF' } } as ReturnType<typeof useSession>;
  vi.mocked(useSession).mockReturnValue(staffState);
  vi.mocked(session.getState).mockReturnValue(staffState);
  const cash: PendingOperation = { ...operation, command: { kind: 'DEPOSIT', body: { accountNumber: '1000000001', amount: 1000 } } };
  writePendingOperation(cash);
  vi.mocked(accountApi.deposit).mockResolvedValue({ status: 200, replayed: true, data: {
    id: operation.key, type: 'DEPOSIT', amount: 1000, accountNumber: '1000000001',
    balanceAfter: 2000, staffId: operation.userId, createdAt: operation.createdAt, note: null,
  } as CashOperationDto });
  setup();
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục yêu cầu đã xác nhận' }));
  expect(await screen.findByText('Phiếu nộp tiền')).toBeTruthy();
  act(() => writePendingOperation({ ...cash, key: '00000000-0000-4000-8000-000000000099',
    command: { kind: 'WITHDRAWAL', body: { accountNumber: '1000000001', amount: 500 } } }));
  expect(await screen.findByText('Yêu cầu chưa rõ kết quả')).toBeTruthy();
  expect(screen.queryByText('Phiếu nộp tiền')).toBeNull();
  expect(screen.getByRole('button', { name: 'Tiếp tục yêu cầu đã xác nhận' })).toBeTruthy();
});
