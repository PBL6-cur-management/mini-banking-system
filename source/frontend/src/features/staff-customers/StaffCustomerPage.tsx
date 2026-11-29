import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { identityApi } from '../../api/identity/endpoints';
import { PATHS } from '../../app/paths';
import { describeError } from '../../shared/errors/error-messages';
import { formatDateTime } from '../../shared/format/date';
import { Alert } from '../../shared/ui/Alert';
import { Card } from '../../shared/ui/Card';
import { Spinner } from '../../shared/ui/Spinner';
import { UserStatusBadge } from './UserStatusBadge';
import { UserStatusToggle } from './UserStatusToggle';
import { CustomerAccountsSection } from '../staff-accounts/CustomerAccountsSection';

export function StaffCustomerPage() {
  const { id } = useParams();
  const user = useQuery({ queryKey: ['user', id], queryFn: () => identityApi.getUser(id!) });

  return (
    <>
      <Link to={PATHS.staff.customers} className="mb-4 inline-flex items-center gap-1 text-sm text-brand-600 hover:underline">
        <ArrowLeft className="size-4" /> Danh sách khách hàng
      </Link>

      {user.isPending && <Spinner />}
      {user.isError && <Alert tone="error">{describeError(user.error)}</Alert>}
      {user.data && (
        <Card className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold text-ink">{user.data.fullName}</h1>
              <UserStatusBadge status={user.data.status} />
            </div>
            <p className="mt-2 break-all text-sm text-gray-600">{user.data.email}</p>
            <p className="text-sm text-gray-600">{user.data.phone}</p>
            <p className="mt-2 text-xs text-gray-500">Tạo lúc {formatDateTime(user.data.createdAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to={`${PATHS.staff.transactions}?userId=${user.data.id}`} className="text-sm font-medium text-brand-600 hover:underline">Giao dịch</Link>
            <UserStatusToggle user={user.data} />
          </div>
        </Card>
      )}

      <section id="customer-accounts" className="mt-6">{user.data && <CustomerAccountsSection customerId={user.data.id} />}</section>
    </>
  );
}
