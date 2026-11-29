import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../../api/dashboard/endpoints';
import type { DegradedPart } from '../../api/dashboard/types';
import { ErrorState } from '../../shared/ui/ErrorState';
import { AccountCards } from './AccountCards';
import { MonthSummaryCard } from './MonthSummaryCard';
import { QuickActions } from './QuickActions';
import { QUICK_ACTIONS } from './quick-actions';
import { RecentTransactions } from './RecentTransactions';

export const DASHBOARD_QUERY_KEY = ['dashboard'] as const;
const TRANSACTION_PART: DegradedPart = 'transaction';
const REPORT_PART: DegradedPart = 'report';

export function DashboardPage() {
  const dashboard = useQuery({ queryKey: DASHBOARD_QUERY_KEY, queryFn: dashboardApi.get });
  if (dashboard.isPending) return <DashboardSkeleton />;
  if (dashboard.isError) return <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />;
  const { accounts, recentTransactions, monthSummary, degraded } = dashboard.data;
  return (
    <div className='space-y-6'>
      <AccountCards accounts={accounts} />
      <QuickActions actions={QUICK_ACTIONS} />
      <div className='grid gap-6 lg:grid-cols-[3fr_2fr]'>
        <RecentTransactions items={recentTransactions} degraded={degraded.includes(TRANSACTION_PART)} onRetry={dashboard.refetch} />
        <MonthSummaryCard summary={monthSummary} degraded={degraded.includes(REPORT_PART)} onRetry={dashboard.refetch} />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div role='status' aria-label='Đang tải tổng quan tài khoản' aria-busy='true' className='animate-pulse space-y-6'>
      <div className='h-8 w-48 rounded bg-gray-200' />
      <div className='h-48 rounded-card bg-brand-50' />
      <div className='grid gap-6 lg:grid-cols-[3fr_2fr]'>
        <div className='h-64 rounded-card bg-gray-200' />
        <div className='h-64 rounded-card bg-gray-200' />
      </div>
    </div>
  );
}
