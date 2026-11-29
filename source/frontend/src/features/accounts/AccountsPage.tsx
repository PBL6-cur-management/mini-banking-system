import { useQuery } from '@tanstack/react-query';
import { accountApi } from '../../api/account/endpoints';
import { PATHS } from '../../app/paths';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { ACCOUNTS_QUERY_KEY } from './account-queries';
import { AccountSummaryCard } from './AccountSummaryCard';
import { OpenAccountButton } from './OpenAccountButton';

export function AccountsPage() {
  const accounts = useQuery({ queryKey: ACCOUNTS_QUERY_KEY, queryFn: accountApi.list });
  if (accounts.isPending) return <Spinner />;
  if (accounts.isError) return <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />;
  const visible = accounts.data.filter((account) => account.status !== 'CLOSED');
  const closed = accounts.data.filter((account) => account.status === 'CLOSED');
  const cards = (items: typeof accounts.data) => items.map((account) => <AccountSummaryCard key={account.id} account={account} to={PATHS.account(account.id)} />);
  return <><PageHeader title="Tài khoản của tôi" actions={<OpenAccountButton />} />
    {visible.length === 0 ? <EmptyState title="Bạn chưa có tài khoản đang hoạt động" description="Chọn Mở tài khoản để tạo tài khoản thanh toán VND." /> : <div className="grid gap-5 lg:grid-cols-2">{cards(visible)}</div>}
    {closed.length > 0 && <details className="mt-6"><summary className="cursor-pointer font-medium">Tài khoản đã đóng ({closed.length})</summary>
      <div className="mt-4 grid gap-4 md:grid-cols-2">{cards(closed)}</div></details>}</>;
}
