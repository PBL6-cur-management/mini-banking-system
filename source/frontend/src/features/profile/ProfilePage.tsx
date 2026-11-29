import { useQuery } from '@tanstack/react-query';
import { identityApi } from '../../api/identity/endpoints';
import { describeError } from '../../shared/errors/error-messages';
import { formatDateTime } from '../../shared/format/date';
import { Alert } from '../../shared/ui/Alert';
import { Card } from '../../shared/ui/Card';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { ChangePasswordForm } from './ChangePasswordForm';
import { PhoneForm } from './PhoneForm';

const ROLE_LABEL = { CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên' } as const;

export function ProfilePage() {
  const me = useQuery({ queryKey: ['me'], queryFn: identityApi.me });

  if (me.isPending) return <Spinner />;
  if (me.isError) return <Alert tone="error">{describeError(me.error)}</Alert>;

  const user = me.data;
  const rows: [string, string][] = [
    ['Họ tên', user.fullName],
    ['Email', user.email],
    ['Số điện thoại', user.phone],
    ['Vai trò', ROLE_LABEL[user.role]],
    ['Ngày tạo', formatDateTime(user.createdAt)],
  ];

  return (
    <>
      <PageHeader title="Hồ sơ" />
      <div className="grid max-w-2xl gap-6">
        <Card>
          <h2 className="mb-4 text-lg font-semibold text-ink">Thông tin cá nhân</h2>
          <dl className="divide-y divide-gray-100">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5 text-sm">
                <dt className="text-gray-500">{label}</dt>
                <dd className="text-right font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
        {user.role === 'CUSTOMER' && <PhoneForm initial={user.phone} />}
        <ChangePasswordForm />
      </div>
    </>
  );
}
