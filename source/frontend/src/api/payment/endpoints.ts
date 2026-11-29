import { api } from '../client';
import type { BillerDto, BillLookupDto, CreateSavedBillRequest, SavedBillDto } from './types';

export const paymentApi = {
  billers: () => api.get<BillerDto[]>('/billers'),
  lookup: (billerCode: string, customerCode: string) => api.get<BillLookupDto>('/bills', { billerCode, customerCode }),
  saved: () => api.get<SavedBillDto[]>('/saved-bills'),
  save: (body: CreateSavedBillRequest) => api.post<SavedBillDto>('/saved-bills', body),
  remove: (id: string) => api.delete(`/saved-bills/${encodeURIComponent(id)}`),
};
