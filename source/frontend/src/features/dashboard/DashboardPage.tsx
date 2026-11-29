import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../../api/dashboard/endpoints';
import type { DegradedPart } from '../../api/dashboard/types';
import { useSession } from '../../auth/useSession';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { AccountCards } from './AccountCards';
import { MonthSummaryCard } from './MonthSummaryCard';
import { QuickActions } from './QuickActions';
import { QUICK_ACTIONS } from './quick-actions';
import { RecentTransactions } from './RecentTransactions';

export const DASHBOARD_QUERY_KEY = ['dashboard'] as const;
const TRANSACTION_PART: DegradedPart = 'transaction';
const REPORT_PART: DegradedPart = 'report';

export function DashboardPage() {
  const { user } = useSession();
  const dashboard = useQuery({ queryKey: DASHBOARD_QUERY_KEY, queryFn: dashboardApi.get });
  if (dashboard.isPending) return <DashboardSkeleton />;
  if (dashboard.isError) return <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />;
  const { accounts, recentTransactions, monthSummary, degraded } = dashboard.data;
  return <>
    <PageHeader title={`Xin chào, ${user?.fullName?.split(' ').pop() ?? 'bạn'}`} subtitle="Cùng xem tài khoản và những giao dịch mới nhất." />
    <AccountCards accounts={accounts} /><QuickActions actions={QUICK_ACTIONS} />
    <div className="mt-7 space-y-6">
      <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,3fr)_minmax(260px,2fr)]">
        <RecentTransactions items={recentTransactions} degraded={degraded.includes(TRANSACTION_PART)} onRetry={dashboard.refetch} />
        <MonthSummaryCard summary={monthSummary} degraded={degraded.includes(REPORT_PART)} onRetry={dashboard.refetch} />
      </div>
    </div>
  </>;
}

function DashboardSkeleton() {
  return <div role="status" aria-label="Đang tải tổng quan tài khoản" aria-busy="true" className="space-y-8"><div className="loading-skeleton"><span /><span /><span /></div><div className="h-40 border-y border-gray-200 bg-white" /><div className="loading-skeleton"><span /><span /><span /></div></div>;
}
