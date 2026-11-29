import { api, apiRequest, type ApiResponse } from '../client';
import type { Page } from '../types';
import type {
  CreateBillPaymentRequest, CreateTransferRequest, StaffTransactionDto, TransactionDetailForStaffDto,
  TransactionDto, TransactionsQuery,
} from './types';

const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';

export const transactionApi = {
  transfer: (body: CreateTransferRequest, key: string) => create<TransactionDto>('/transactions/transfers', body, key),
  billPayment: (body: CreateBillPaymentRequest, key: string) => create<TransactionDto>('/transactions/bill-payments', body, key),
  list: (q: TransactionsQuery) => api.get<Page<TransactionDto>>('/transactions', { ...q }),
  get: (id: string) => api.get<TransactionDto>(`/transactions/${id}`),
  staffList: (q: TransactionsQuery) => api.get<Page<StaffTransactionDto>>('/transactions', { ...q }),
  staffGet: (id: string) => api.get<TransactionDetailForStaffDto>(`/transactions/${id}`),
};

function create<T>(path: string, body: unknown, key: string): Promise<ApiResponse<T>> {
  return apiRequest<T>(path, { method: 'POST', body, headers: { [IDEMPOTENCY_KEY_HEADER]: key } });
}
