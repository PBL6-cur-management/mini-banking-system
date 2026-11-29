export const DegradedPart = { TRANSACTION: 'transaction', REPORT: 'report' } as const;
export type DegradedPart = (typeof DegradedPart)[keyof typeof DegradedPart];

export interface MonthSummary {
  month: string;
  totalIn: number;
  totalOut: number;
  dataAsOf: string | null;
}

export interface DashboardDto {
  accounts: unknown[];
  recentTransactions: unknown[] | null;
  monthSummary: MonthSummary | null;
  degraded: DegradedPart[];
}
