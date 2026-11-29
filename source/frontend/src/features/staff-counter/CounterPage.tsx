import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import { PATHS } from '../../app/paths';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { MonitorTable } from '../staff-transactions/MonitorTable';
import { StaffSearchBox } from '../staff-customers/StaffSearchBox';
import { readRecentAccounts } from './recent-accounts';

export function CounterPage() {
  const recentAccounts = readRecentAccounts();
  const transactions = useQuery({ queryKey: ['staff-transactions', 'recent'], queryFn: () => transactionApi.staffList({ page: 1, pageSize: 5 }) });
  return <><PageHeader title="Giao dịch quầy" subtitle="Tìm khách hàng hoặc tài khoản để nộp và rút tiền." /><div className="mb-7 max-w-2xl"><StaffSearchBox autoFocus />{recentAccounts.length > 0 ? <details className="mt-4"><summary className="cursor-pointer text-sm text-brand-600">Tài khoản vừa xem ({recentAccounts.length})</summary><div className="mt-2 divide-y divide-gray-100">{recentAccounts.map((a) => <Link key={a.id} to={PATHS.staff.account(a.id)} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span className="font-medium tabular-nums">{a.accountNumber}</span><span className="text-gray-500">{a.ownerName}</span><span className="text-brand-600">Mở tài khoản</span></Link>)}</div></details> : <p className="mt-3 text-xs text-gray-500">Tài khoản đã mở sẽ xuất hiện ở đây để truy cập lại.</p>}</div><section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Giao dịch gần đây</h2><Link to={PATHS.staff.transactions} className="text-sm font-medium text-brand-600 hover:underline">Xem tất cả</Link></div>{transactions.isError ? <ErrorState error={transactions.error} onRetry={() => void transactions.refetch()} /> : <MonitorTable rows={transactions.data?.items} loading={transactions.isPending} />}</section></>;
}
