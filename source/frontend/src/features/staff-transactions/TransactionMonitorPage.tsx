import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import { formatDateTime } from '../../shared/format/date';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Pagination } from '../../shared/ui/Pagination';
import { Card } from '../../shared/ui/Card';
import { withPage } from '../accounts/statement-range';
import { TRANSACTIONS_QUERY_KEY } from '../transactions/transaction-queries';
import { MONITOR_REFRESH_MS, readMonitorQuery, toMonitorParams } from './monitor.constants';
import { MonitorFilters } from './MonitorFilters';
import { MonitorTable } from './MonitorTable';

const DEFAULT_PAGE_SIZE = 20;

export function TransactionMonitorPage() {
  const [params, setParams] = useSearchParams();
  const query = readMonitorQuery(params);
  const list = useQuery({
    queryKey: [...TRANSACTIONS_QUERY_KEY, 'staff', query],
    queryFn: () => transactionApi.staffList(query),
    refetchInterval: MONITOR_REFRESH_MS,
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader title="Giám sát giao dịch" subtitle="Theo dõi trạng thái và tra cứu giao dịch toàn hệ thống." actions={list.dataUpdatedAt
        ? <span className="text-sm text-gray-500">Cập nhật {formatDateTime(new Date(list.dataUpdatedAt).toISOString())}</span> : undefined} />
      <Card className="staff-panel staff-filter-panel">
        <div className="staff-panel-heading">
          <h2>Bộ lọc giao dịch</h2>
          <p>Lọc theo mã, loại, trạng thái hoặc khoảng ngày.</p>
        </div>
        <MonitorFilters value={query} onChange={(q) => setParams(toMonitorParams(q))} />
      </Card>
      <Card className="staff-panel staff-results-panel">
        <div className="staff-panel-heading staff-panel-heading-row">
          <div>
            <h2>Kết quả giao dịch</h2>
            <p>Danh sách giao dịch phù hợp với điều kiện lọc.</p>
          </div>
          {list.data && <span className="staff-result-count">{list.data.total} kết quả</span>}
        </div>
        {list.isError
          ? <ErrorState error={list.error} onRetry={() => void list.refetch()} />
          : <MonitorTable rows={list.data?.items} loading={list.isPending} />}
        {!list.isError && list.data && (
          <div className="staff-pagination">
            <Pagination page={query.page} pageSize={list.data.pageSize ?? DEFAULT_PAGE_SIZE} total={list.data.total}
              onChange={(p) => setParams((prev) => withPage(prev, p))} />
          </div>
        )}
      </Card>
    </>
  );
}
