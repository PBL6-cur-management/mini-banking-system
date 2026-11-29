import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { transactionApi } from '../../api/transaction/endpoints';
import { formatDateTime } from '../../shared/format/date';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Pagination } from '../../shared/ui/Pagination';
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
      <PageHeader title="Giám sát giao dịch" actions={list.dataUpdatedAt
        ? <span className="text-sm text-gray-500">Cập nhật {formatDateTime(new Date(list.dataUpdatedAt).toISOString())}</span> : undefined} />
      <MonitorFilters value={query} onChange={(q) => setParams(toMonitorParams(q))} />
      {list.isError
        ? <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        : <MonitorTable rows={list.data?.items} loading={list.isPending} />}
      <Pagination page={query.page} pageSize={list.data?.pageSize ?? DEFAULT_PAGE_SIZE} total={list.data?.total ?? 0}
        onChange={(p) => setParams((prev) => withPage(prev, p))} />
    </>
  );
}
