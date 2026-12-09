import { api, apiRequest, type ApiResponse } from '../client';
import type { DailyTransferLimitResponse } from './types';
export const getDailyTransferLimit = () => api.get<DailyTransferLimitResponse>('/transactions/limits/today');
import type { Page } from '../types';
import type {
  CreateBillPaymentRequest, CreateTransferRequest, StaffTransactionDto, TransactionDetailForStaffDto,
  TransactionDto, TransactionsQuery,
} from './types';

const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

export const transactionApi = {
  getDailyTransferLimit,
  transfer: (body: CreateTransferRequest, key: string) => create<TransactionDto>('/transactions/transfers', body, key),
  billPayment: (body: CreateBillPaymentRequest, key: string) => create<TransactionDto>('/transactions/bill-payments', body, key),
  list: (q: TransactionsQuery) => api.get<Page<TransactionDto>>('/transactions', { ...q }),
  get: async (id: string): Promise<TransactionDto> => {
    const response = await apiRequest<TransactionDto>(`/transactions/${id}`);
    return { ...response.data, requestId: response.requestId };
  },
  staffList: (q: TransactionsQuery) => api.get<Page<StaffTransactionDto>>('/transactions', { ...q }),
  staffGet: (id: string) => api.get<TransactionDetailForStaffDto>(`/transactions/${id}`),
};

function create<T>(path: string, body: unknown, key: string): Promise<ApiResponse<T>> {
  return apiRequest<T>(path, { method: 'POST', body, headers: { [IDEMPOTENCY_KEY_HEADER]: key } });
}
