import { api, downloadFile } from '../client';
import type { CashflowResponse } from './types';
export const getCashflow = (days = 14, accountId?: string) => api.get<CashflowResponse>('/reports/cashflow', { days, accountId });
import type { BillerReportDto, DailyReportDto, ExportQuery, MonthlyReportDto, TransactionReportDto } from './types';

export const reportApi = {
  getCashflow,
  monthly: (month: string, accountId?: string) => api.get<MonthlyReportDto>('/reports/monthly', { month, accountId }),
  transactions: (q: ExportQuery) => api.get<TransactionReportDto>('/reports/transactions/export', { ...q, format: 'json' }),
  exportTransactions: (q: ExportQuery, format: 'csv' | 'pdf') => downloadFile('/reports/transactions/export', { ...q, format }, `minibank_${q.from}_${q.to}.${format}`),
  daily: (date: string) => api.get<DailyReportDto>('/reports/daily', { date, format: 'json' }),
  exportDaily: (date: string) => downloadFile('/reports/daily', { date, format: 'csv' }, `minibank_daily_${date}.csv`),
  billers: (from: string, to: string) => api.get<BillerReportDto>('/reports/billers', { from, to, format: 'json' }),
  exportBillers: (from: string, to: string) => downloadFile('/reports/billers', { from, to, format: 'csv' }, `minibank_billers_${from}_${to}.csv`),
};
