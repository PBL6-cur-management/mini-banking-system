import { act, cleanup, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { transactionApi } from '../../api/transaction/endpoints';
import type { TransactionDto } from '../../api/transaction/types';
import { useTransaction } from './transaction-queries';

vi.mock('../../api/transaction/endpoints', () => ({ transactionApi: { get: vi.fn() } }));
const pending = { id: 'txn-1', status: 'FUNDS_HELD' } as TransactionDto;
let client: QueryClient;
beforeEach(() => {
  vi.useFakeTimers();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(transactionApi.get).mockReset().mockResolvedValue(pending);
});
afterEach(() => { cleanup(); client.clear(); onlineManager.setOnline(true); vi.useRealTimers(); });
const advance = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
function setup() {
  return renderHook(() => useTransaction('txn-1'), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

it('continues beyond two minutes and stops only at a final status', async () => {
  setup();
  await advance(124_000);
  expect(vi.mocked(transactionApi.get).mock.calls.length).toBeGreaterThan(60);
  vi.mocked(transactionApi.get).mockResolvedValue({ ...pending, status: 'COMPLETED' });
  await advance(2_100);
  const calls = vi.mocked(transactionApi.get).mock.calls.length;
  await advance(10_000);
  expect(transactionApi.get).toHaveBeenCalledTimes(calls);
});

it('preserves the last result on failure and recovers on the next poll', async () => {
  const { result } = setup();
  await advance(10);
  vi.mocked(transactionApi.get).mockRejectedValueOnce(new Error('Network unavailable'));
  await advance(2_000);
  expect(result.current.data?.status).toBe('FUNDS_HELD');
  expect(result.current.isError).toBe(true);
  await advance(2_000);
  expect(result.current.isSuccess).toBe(true);
});

it('pauses offline and resumes when connectivity returns', async () => {
  setup();
  await advance(10);
  act(() => onlineManager.setOnline(false));
  const calls = vi.mocked(transactionApi.get).mock.calls.length;
  await advance(10_000);
  expect(transactionApi.get).toHaveBeenCalledTimes(calls);
  act(() => onlineManager.setOnline(true));
  await advance(10);
  expect(vi.mocked(transactionApi.get).mock.calls.length).toBeGreaterThan(calls);
});
