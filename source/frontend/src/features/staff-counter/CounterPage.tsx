import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import { PATHS } from '../../app/paths';
import { ErrorState } from '../../shared/ui/ErrorState';
import { Card } from '../../shared/ui/Card';
import { PageHeader } from '../../shared/ui/PageHeader';
import { MonitorTable } from '../staff-transactions/MonitorTable';
import { StaffSearchBox } from '../staff-customers/StaffSearchBox';
import { readRecentAccounts } from './recent-accounts';

export function CounterPage() {
  const recentAccounts = readRecentAccounts();
  const transactions = useQuery({ queryKey: ['staff-transactions', 'recent'], queryFn: () => transactionApi.staffList({ page: 1, pageSize: 5 }) });
  return (
    <>
      <PageHeader title="Giao dịch quầy" subtitle="Tra cứu khách hàng hoặc tài khoản để nộp và rút tiền." />
      <div className="staff-counter-grid">
        <Card className="staff-panel">
          <div className="staff-panel-heading">
            <h2>Tra cứu khách hàng</h2>
            <p>Tìm theo họ tên, email, số điện thoại hoặc số tài khoản.</p>
          </div>
          <StaffSearchBox autoFocus />
          {recentAccounts.length > 0 ? (
            <details className="staff-recent-accounts">
              <summary>Tài khoản vừa xem ({recentAccounts.length})</summary>
              <div className="staff-recent-account-list">
                {recentAccounts.map((a) => (
                  <Link key={a.id} to={PATHS.staff.account(a.id)} className="staff-recent-account">
                    <span className="font-semibold tabular-nums">{a.accountNumber}</span>
                    <span className="text-gray-500">{a.ownerName}</span>
                    <span className="text-brand-600">Mở tài khoản</span>
                  </Link>
                ))}
              </div>
            </details>
          ) : (
            <p className="staff-recent-hint">Tài khoản đã mở sẽ xuất hiện ở đây để truy cập lại.</p>
          )}
        </Card>

        <Card className="staff-panel staff-recent-transactions">
          <div className="staff-panel-heading staff-panel-heading-row">
            <div>
              <h2>Giao dịch gần đây</h2>
              <p>Các giao dịch mới nhất trong hệ thống.</p>
            </div>
            <Link to={PATHS.staff.transactions} className="staff-panel-link">Xem tất cả</Link>
          </div>
          {transactions.isError
            ? <ErrorState error={transactions.error} onRetry={() => void transactions.refetch()} />
            : <MonitorTable rows={transactions.data?.items} loading={transactions.isPending} />}
        </Card>
      </div>
    </>
  );
}
