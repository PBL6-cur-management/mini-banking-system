import type { MonthSummary } from '../../api/dashboard/types';
import { formatDateTime } from '../../shared/format/date';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { MoneyText } from '../../shared/ui/MoneyText';

const PERCENT_SCALE = 100;

export function MonthSummaryCard({ summary, degraded, onRetry }: {
  summary: MonthSummary | null;
  degraded: boolean;
  onRetry: () => void;
}) {
  const title = summary ? `Thu chi tháng ${formatMonth(summary.month)}` : 'Thu chi tháng này';
  const total = summary ? summary.totalIn + summary.totalOut : 0;
  return (
    <Card className='space-y-4'>
      <h2 className='text-lg font-semibold'>{title}</h2>
      {degraded || !summary ? (
        <Alert tone='warning'>
          <p>Báo cáo tạm thời chưa sẵn sàng.</p>
          <Button variant='ghost' className='mt-2' onClick={() => onRetry()}>Thử lại</Button>
        </Alert>
      ) : (
        <>
          <div className='grid grid-cols-2 gap-4'>
            <div>
              <p className='mb-2 text-sm text-gray-500'>Tiền vào</p>
              <MoneyText amount={summary.totalIn} sign='IN' className='font-semibold' />
            </div>
            <div>
              <p className='mb-2 text-sm text-gray-500'>Tiền ra</p>
              <MoneyText amount={summary.totalOut} sign='OUT' className='font-semibold' />
            </div>
          </div>
          <div aria-hidden='true' className='flex h-3 overflow-hidden rounded-full bg-gray-200'>
            {total > 0 && (
              <>
                <div className='bg-credit' style={{ width: `${summary.totalIn / total * PERCENT_SCALE}%` }} />
                <div className='bg-debit' style={{ width: `${summary.totalOut / total * PERCENT_SCALE}%` }} />
              </>
            )}
          </div>
          <p className='text-xs text-gray-500'>
            {summary.dataAsOf ? `Số liệu tính đến ${formatDateTime(summary.dataAsOf)}` : 'Chưa có dữ liệu trong tháng'}
          </p>
        </>
      )}
    </Card>
  );
}

function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  return `${monthNumber}/${year}`;
}
