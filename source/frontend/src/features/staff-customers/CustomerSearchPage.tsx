import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { identityApi } from '../../api/identity/endpoints';
import { PATHS } from '../../app/paths';
import { describeError } from '../../shared/errors/error-messages';
import { formatDateTime } from '../../shared/format/date';
import { Alert } from '../../shared/ui/Alert';
import { Card } from '../../shared/ui/Card';
import { EmptyState } from '../../shared/ui/EmptyState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Pagination } from '../../shared/ui/Pagination';
import { Spinner } from '../../shared/ui/Spinner';
import { StaffSearchBox } from './StaffSearchBox';
import { UserStatusBadge } from './UserStatusBadge';
import { useSearchParamsState } from './useSearchParamsState';

export function CustomerSearchPage() {
  const navigate = useNavigate();
  const { q, page, setQuery, setPage } = useSearchParamsState();

  const users = useQuery({
    queryKey: ['users', q, page],
    queryFn: () => identityApi.searchUsers(q, page),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader title="Khách hàng" subtitle="Tìm khách hàng để xem và quản lý tài khoản" />

      <div className="mb-4"><StaffSearchBox key={q} initial={q} onSubmit={setQuery} /></div>

      {users.isPending && <Spinner />}
      {users.isError && <Alert tone="error">{describeError(users.error)}</Alert>}
      {users.data && (
        <Card className="space-y-4 p-0">
          {users.data.items.length === 0 ? (
            <EmptyState title="Không tìm thấy khách hàng" description="Thử phần đầu email hoặc số điện thoại, hoặc một phần họ tên." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Họ tên</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Số điện thoại</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-4 py-3 font-medium">Ngày tạo</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {users.data.items.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => navigate(PATHS.staff.customer(u.id))}
                      className="cursor-pointer border-b border-gray-100 hover:bg-brand-50"
                    >
                      <td className="px-4 py-3 font-medium text-ink">{u.fullName}</td>
                      <td className="px-4 py-3">{u.email}</td>
                      <td className="px-4 py-3">{u.phone}</td>
                      <td className="px-4 py-3">
                        <UserStatusBadge status={u.status} />
                      </td>
                      <td className="px-4 py-3">{formatDateTime(u.createdAt)}</td>
                      <td className="px-4 py-3 text-brand-600">
                        Xem
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="px-4 pb-4">
            <Pagination page={users.data.page} pageSize={users.data.pageSize} total={users.data.total} onChange={setPage} />
          </div>
        </Card>
      )}
    </>
  );
}
