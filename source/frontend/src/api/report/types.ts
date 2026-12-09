export type ActivityKind = 'TRANSFER' | 'BILL_PAYMENT' | 'DEPOSIT' | 'WITHDRAWAL';
export interface MonthlyReportDto {
  month: string; accountId: string | null; totalIn: number; totalOut: number; net: number;
  inBreakdown: { transferIn: number; deposit: number };
  outBreakdown: { transferOut: number; withdrawal: number; billPayments: { billerCode: string; count: number; amount: number }[] };
  failedCount: number;
  daily: { date: string; in: number; out: number }[];
  previousMonth: { totalIn: number; totalOut: number };
  dataAsOf: string | null;
}
export interface TransactionReportDto {
  accountId: string; accountNumber: string; ownerName: string; from: string; to: string;
  rows: {
    occurredAt: string; kind: ActivityKind; direction: 'IN' | 'OUT'; counterparty: string;
    amount: number; status: 'COMPLETED' | 'FAILED'; failureReason: string | null; referenceId: string;
  }[];
  totals: { in: number; out: number }; dataAsOf: string | null;
}
export interface DailyReportDto {
  date: string; source: 'SUMMARY' | 'LIVE';
  byKind: { kind: ActivityKind; status: 'COMPLETED' | 'FAILED'; count: number; amount: number }[];
  failureRate: number; failureReasons: { reason: string; count: number }[];
  last7Days: { date: string; count: number; amount: number }[];
  dataAsOf: string | null;
}
export interface BillerReportDto {
  from: string; to: string;
  billers: { billerCode: string; succeededCount: number; succeededAmount: number; failures: { reason: string; count: number }[] }[];
  dataAsOf: string | null;
}
export interface ExportQuery { accountId: string; from: string; to: string }

export interface CashflowDayPoint { date: string; label: string; inflow: number; outflow: number; net: number; count: number }
export interface CashflowResponse {
 days: number; from: string; to: string; dataAsOf: string | null;
 totals: { inflow: number; outflow: number; net: number; count: number };
 byKind: { transferIn: number; transferOut: number; deposit: number; withdrawal: number; billPayment: number };
 series: CashflowDayPoint[];
}