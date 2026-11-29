import type { AccountDto } from '../account/types';
import type { TransactionDto } from '../transaction/types';

export type DegradedPart = 'transaction' | 'report';

export interface MonthSummary {
  month: string;
  totalIn: number;
  totalOut: number;
  dataAsOf: string | null;
}

export interface DashboardDto {
  accounts: AccountDto[];
  recentTransactions: TransactionDto[] | null;
  monthSummary: MonthSummary | null;
  degraded: DegradedPart[];
}
