import type { UseQueryResult } from '@tanstack/react-query';
import type { TransactionDto } from '../../api/transaction/types';
import { formatDateTime } from '../../shared/format/date';
import { isFinalStatus } from '../../shared/labels/transaction-labels';
import { useOnlineStatus } from '../../shared/network/useOnlineStatus';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';

export function TransactionTracking({ transaction, query }: {
  transaction: TransactionDto;
  query: UseQueryResult<TransactionDto>;
}) {
  const online = useOnlineStatus();
  if (isFinalStatus(transaction.status)) return null;

  const message = !online
    ? 'Đang mất kết nối. Thông tin bên dưới là lần nhận gần nhất; sẽ tiếp tục cập nhật khi có mạng.'
    : query.isError
      ? 'Chưa cập nhật được kết quả. Hệ thống sẽ tiếp tục kiểm tra; vui lòng không tạo lại giao dịch.'
      : 'Giao dịch đang được xử lý. Kết quả tự cập nhật mỗi 2 giây khi bạn mở trang này.';

  return <div className="my-4 space-y-2">
    <Alert tone={!online || query.isError ? 'warning' : 'info'}>{message}</Alert>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-gray-500">Nhận kết quả gần nhất: {formatDateTime(new Date(query.dataUpdatedAt).toISOString())}</p>
      <Button variant="secondary" disabled={!online} loading={query.isFetching} onClick={() => void query.refetch()}>
        Kiểm tra lại
      </Button>
    </div>
  </div>;
}
