import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import { PATHS } from '../../app/paths';
import { Card } from '../../shared/ui/Card';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { MonitorTable } from '../staff-transactions/MonitorTable';
import { StaffSearchBox } from '../staff-customers/StaffSearchBox';
import { readRecentAccounts } from './recent-accounts';

const RECENT_TRANSACTIONS = 5;

export function CounterPage() {
  const recentAccounts = readRecentAccounts();
  const transactions = useQuery({ queryKey: ['staff-transactions', 'recent'], queryFn: () => transactionApi.staffList({ page: 1, pageSize: RECENT_TRANSACTIONS }) });
  return <>
    <PageHeader title="Giao dịch quầy" subtitle="Tìm khách hàng hoặc tài khoản, mở tài khoản để nộp hoặc rút tiền" />
    <div className="space-y-6">
      <StaffSearchBox autoFocus />
      <Card><h2 className="mb-3 text-lg font-semibold">Tài khoản vừa xem</h2>
        {recentAccounts.length === 0 ? <EmptyState title="Chưa xem tài khoản nào" description="Tài khoản bạn mở sẽ hiện ở đây để quay lại nhanh." />
          : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{recentAccounts.map((a) => (
            <Link key={a.id} to={PATHS.staff.account(a.id)} className="rounded-lg border border-gray-200 p-3 hover:border-brand-600 hover:bg-brand-50">
              <p className="font-medium tracking-wider">{a.accountNumber}</p><p className="text-sm text-gray-500">{a.ownerName}</p></Link>))}</div>}
      </Card>
      <Card className="p-0"><div className="flex items-center justify-between px-4 pt-4"><h2 className="text-lg font-semibold">Giao dịch gần đây</h2>
        <Link to={PATHS.staff.transactions} className="text-sm text-brand-600 hover:underline">Xem tất cả →</Link></div>
        {transactions.isError ? <ErrorState error={transactions.error} onRetry={() => void transactions.refetch()} />
          : <MonitorTable rows={transactions.data?.items} loading={transactions.isPending} />}
      </Card>
    </div>
  </>;
}
