import { api, apiRequest, type ApiResponse } from '../client';
import type { Page } from '../types';
import type { AccountDto, AccountDetailDto, AccountLookupDto, BeneficiaryDto, CashOperationDto, CashOperationRequest, EntriesQuery, EntryDto } from './types';

const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const accountApi = {
  list: () => api.get<AccountDto[]>('/accounts'),
  listByOwner: (ownerId: string) => api.get<AccountDto[]>('/accounts', { ownerId }),
  findByNumber: (number: string) => api.get<AccountDto[]>('/accounts', { number }),
  get: (id: string) => api.get<AccountDetailDto>(`/accounts/${id}`),
  entries: (id: string, query: EntriesQuery) => api.get<Page<EntryDto>>(`/accounts/${id}/entries`, { ...query }),
  open: () => api.post<AccountDto>('/accounts'),
  close: (id: string) => api.post<AccountDto>(`/accounts/${id}/close`),
  lookup: (number: string) => api.get<AccountLookupDto>('/accounts/lookup', { number }),
  setStatus: (id: string, status: 'ACTIVE' | 'FROZEN') => api.patch<AccountDto>(`/accounts/${id}/status`, { status }),
  deposit: (body: CashOperationRequest, key: string) => cash('/accounts/deposits', body, key),
  withdraw: (body: CashOperationRequest, key: string) => cash('/accounts/withdrawals', body, key),
};
function cash(path: string, body: CashOperationRequest, key: string): Promise<ApiResponse<CashOperationDto>> {
  return apiRequest<CashOperationDto>(path, { method: 'POST', body, headers: { [IDEMPOTENCY_KEY_HEADER]: key } });
}
export const beneficiaryApi = {
  list: () => api.get<BeneficiaryDto[]>('/beneficiaries'),
  create: (accountNumber: string, nickname: string) => api.post<BeneficiaryDto>('/beneficiaries', { accountNumber, nickname }),
  rename: (id: string, nickname: string) => api.patch<BeneficiaryDto>(`/beneficiaries/${id}`, { nickname }),
  remove: (id: string) => api.delete(`/beneficiaries/${id}`),
};
