import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { PATHS } from '../../app/paths';
import { useLinkProps } from '../../shared/hooks/useLinkProps';
import { formatDay } from '../../shared/format/date';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_TONE } from '../../shared/labels/account-labels';
import { Badge } from '../../shared/ui/Badge';
import { Card } from '../../shared/ui/Card';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { Spinner } from '../../shared/ui/Spinner';

export function CustomerAccountsSection({ customerId }: { customerId: string }) {
  const linkProps = useLinkProps();
  const accounts = useQuery({
    queryKey: ['accounts', 'owner', customerId],
    queryFn: () => accountApi.listByOwner(customerId),
  });
  if (accounts.isPending) return <Spinner />;
  if (accounts.isError) return <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />;
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold">Tài khoản của khách hàng</h2>
      {accounts.data.length === 0 ? (
        <EmptyState title="Khách hàng chưa có tài khoản" />
      ) : (
        <>
          <ul className="divide-y divide-gray-100 md:hidden">
            {accounts.data.map((account) => (
              <li key={account.id} className="py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link
                    to={PATHS.staff.account(account.id)}
                    className="inline-flex min-h-11 items-center font-medium tabular-nums text-brand-600 hover:underline"
                    aria-label={`Mở tài khoản ${account.accountNumber}`}
                  >
                    {account.accountNumber}
                  </Link>
                  <span className="whitespace-nowrap">
                    <Badge tone={ACCOUNT_STATUS_TONE[account.status]}>{ACCOUNT_STATUS_LABEL[account.status]}</Badge>
                  </span>
                </div>
                <dl className="mt-2 space-y-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                    <dt className="text-gray-500">Số dư</dt>
                    <dd>
                      <MoneyText amount={account.balance} />
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                    <dt className="text-gray-500">Khả dụng</dt>
                    <dd className="font-medium">
                      <MoneyText amount={account.availableBalance} />
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                    <dt className="text-gray-500">Mở ngày</dt>
                    <dd>{formatDay(account.createdAt)}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="p-2">Số TK</th>
                  <th className="p-2">Trạng thái</th>
                  <th className="p-2">Số dư</th>
                  <th className="p-2">Khả dụng</th>
                  <th className="p-2">Mở ngày</th>
                </tr>
              </thead>
              <tbody>
                {accounts.data.map((account) => (
                  <tr
                    key={account.id}
                    className="cursor-pointer border-t border-gray-100 hover:bg-brand-50"
                    {...linkProps(PATHS.staff.account(account.id))}
                  >
                    <td className="p-2 font-medium text-brand-600">{account.accountNumber}</td>
                    <td className="p-2">
                      <Badge tone={ACCOUNT_STATUS_TONE[account.status]}>{ACCOUNT_STATUS_LABEL[account.status]}</Badge>
                    </td>
                    <td className="p-2">
                      <MoneyText amount={account.balance} />
                    </td>
                    <td className="p-2">
                      <MoneyText amount={account.availableBalance} />
                    </td>
                    <td className="p-2">{formatDay(account.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
