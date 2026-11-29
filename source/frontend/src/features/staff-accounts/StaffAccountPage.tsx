import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { PATHS } from '../../app/paths';
import { PageHeader } from '../../shared/ui/PageHeader';
import { AccountDetailView } from '../accounts/AccountDetailView';
import { accountQueryKey } from '../accounts/account-queries';
import { rememberAccount } from '../staff-counter/recent-accounts';
import { StaffCashPanel } from '../staff-counter/StaffCashPanel';
import { AccountStatusToggle } from './AccountStatusToggle';

export function StaffAccountPage() {
  const { id = '' } = useParams();
  const account = useQuery({ queryKey: accountQueryKey(id), queryFn: () => accountApi.get(id) });
  useEffect(() => { if (account.data) rememberAccount(account.data); }, [account.data]);
  return <>
    {account.data
      ? <Link to={PATHS.staff.customer(account.data.ownerId)} className="no-print mb-4 inline-block text-brand-600">← {account.data.ownerName}</Link>
      : <Link to={PATHS.staff.customers} className="no-print mb-4 inline-block text-brand-600">← Khách hàng</Link>}
    <div className="no-print"><PageHeader title="Chi tiết tài khoản" /></div>
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="no-print"><AccountDetailView accountId={id} mode="staff" actions={account.data && <AccountStatusToggle account={account.data} />} /></div>
      {account.data && account.data.status !== 'CLOSED' && <section><h2 className="no-print mb-3 text-lg font-semibold">Nộp / rút tiền</h2><StaffCashPanel account={account.data} /></section>}
    </div>
  </>;
}
