import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { reportApi } from '../../api/report/endpoints';
import type { DailyReportDto } from '../../api/report/types';
import { describeError } from '../../shared/errors/error-messages';
import { BILLER_LABEL } from '../../shared/labels/payment-labels';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { TextField } from '../../shared/ui/TextField';
import { DataAsOf, DateRange } from './ReportComponents';
import { ACTIVITY_KIND_LABEL, failureLabel, monthStart, rangeError, REPORTS_QUERY_KEY, todayVn } from './report-utils';

export function StaffReportsPage() {
  return (
    <>
      <PageHeader title="Báo cáo hoạt động" subtitle="Theo dõi giao dịch toàn hệ thống và hoạt động thu hộ." />
      <div className="space-y-5">
        <DailyReport />
        <BillerReport />
      </div>
    </>
  );
}

function DailyReport() {
  const [date, setDate] = useState(todayVn);
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const daily = useQuery({
    queryKey: [...REPORTS_QUERY_KEY, 'daily', date],
    queryFn: () => reportApi.daily(date),
    enabled: validDate,
  });
  const download = useMutation({ mutationFn: () => reportApi.exportDaily(date) });
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Hoạt động ngày</h2>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => void daily.refetch()} disabled={!validDate || daily.isFetching}>
            Cập nhật
          </Button>
          <Button
            onClick={() => download.mutate()}
            disabled={!daily.data || !validDate || daily.isError}
            loading={download.isPending}
          >
            Tải CSV
          </Button>
        </div>
      </div>
      <div className="mb-5 max-w-xs">
        <TextField
          label="Ngày báo cáo"
          type="date"
          required
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            download.reset();
          }}
        />
      </div>
      {download.isError && <Alert tone="error">{describeError(download.error)}</Alert>}
      {!validDate ? (
        <Alert tone="warning">Chọn ngày để xem báo cáo.</Alert>
      ) : daily.isPending ? (
        <Spinner />
      ) : daily.isError ? (
        <ErrorState error={daily.error} onRetry={() => void daily.refetch()} />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <p className="text-sm">
              Tỷ lệ giao dịch thất bại:{' '}
              <strong className="tabular-nums">
                {new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 2 }).format(
                  daily.data.failureRate,
                )}
              </strong>
            </p>
            <Badge tone="neutral">{daily.data.source === 'SUMMARY' ? 'Số liệu đã tổng hợp' : 'Số liệu hiện tại'}</Badge>
          </div>
          {!daily.data.byKind.length ? (
            <EmptyState title="Chưa có giao dịch trong ngày" />
          ) : (
            <DailyKindSummary rows={daily.data.byKind} />
          )}
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div>
              <h3 className="mb-3 text-sm font-semibold">Lý do thất bại</h3>
              <Failures rows={daily.data.failureReasons} />
            </div>
            <div>
              <h3 className="mb-3 text-sm font-semibold">7 ngày gần nhất · giao dịch thành công</h3>
              <div className="space-y-3">
                {daily.data.last7Days.map((day) => {
                  const max = Math.max(1, ...daily.data.last7Days.map((d) => d.count));
                  return (
                    <div key={day.date}>
                      <div className="flex flex-wrap justify-between gap-2 text-xs">
                        <span>{day.date}</span>
                        <span>
                          {day.count} giao dịch · <MoneyText amount={day.amount} />
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded bg-gray-100">
                        <div className="h-2 rounded bg-brand-600" style={{ width: `${(day.count / max) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <DataAsOf value={daily.data.dataAsOf} />
        </>
      )}
    </Card>
  );
}

function BillerReport() {
  const today = todayVn();
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [range, setRange] = useState({ from: monthStart(today), to: today });
  const error = rangeError(from, to);
  const billers = useQuery({
    queryKey: [...REPORTS_QUERY_KEY, 'billers', range],
    queryFn: () => reportApi.billers(range.from, range.to),
  });
  const download = useMutation({ mutationFn: () => reportApi.exportBillers(range.from, range.to) });
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Thu hộ theo nhà cung cấp</h2>
        <Button
          onClick={() => download.mutate()}
          loading={download.isPending}
          disabled={!billers.data || billers.isError}
        >
          Tải CSV
        </Button>
      </div>
      <form
        className="mb-5 grid items-end gap-4 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!error) {
            setRange({ from, to });
            download.reset();
            if (range.from === from && range.to === to) void billers.refetch();
          }
        }}
      >
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <Button type="submit" disabled={!!error} loading={billers.isFetching}>
          Xem báo cáo
        </Button>
        {error && (
          <p role="alert" className="text-sm text-debit sm:col-span-3">
            {error}
          </p>
        )}
      </form>
      {download.isError && <Alert tone="error">{describeError(download.error)}</Alert>}
      {billers.isPending ? (
        <Spinner />
      ) : billers.isError ? (
        <ErrorState error={billers.error} onRetry={() => void billers.refetch()} />
      ) : (
        <>
          <p className="mb-3 text-sm text-gray-500">
            Khoảng báo cáo: {billers.data.from} – {billers.data.to}
          </p>
          {!billers.data.billers.length ? (
            <EmptyState title="Chưa có giao dịch thu hộ" />
          ) : (
            <>
              <ul className="divide-y divide-gray-200 md:hidden">
                {billers.data.billers.map((b) => (
                  <li key={b.billerCode} className="py-5 first:pt-0 last:pb-0">
                    <h3 className="font-semibold">{BILLER_LABEL[b.billerCode] ?? b.billerCode}</h3>
                    <dl className="my-3 space-y-2 text-sm">
                      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                        <dt className="text-gray-500">Số hóa đơn thành công</dt>
                        <dd className="font-medium tabular-nums">{b.succeededCount}</dd>
                      </div>
                      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                        <dt className="text-gray-500">Tổng tiền thành công</dt>
                        <dd className="font-medium">
                          <MoneyText amount={b.succeededAmount} />
                        </dd>
                      </div>
                    </dl>
                    <h4 className="mb-2 text-sm font-medium">Lần thất bại theo lý do</h4>
                    <Failures rows={b.failures} />
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Báo cáo thu hộ và thất bại theo nhà cung cấp</caption>
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="py-3 pr-4">Nhà cung cấp</th>
                      <th className="pr-4 text-right">Số hóa đơn thành công</th>
                      <th className="pr-4 text-right">Tổng tiền thành công</th>
                      <th>Lần thất bại theo lý do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {billers.data.billers.map((b) => (
                      <tr key={b.billerCode} className="border-b border-gray-100">
                        <th className="whitespace-nowrap py-4 pr-4 font-medium">
                          {BILLER_LABEL[b.billerCode] ?? b.billerCode}
                        </th>
                        <td className="pr-4 text-right tabular-nums">{b.succeededCount}</td>
                        <td className="whitespace-nowrap pr-4 text-right">
                          <MoneyText amount={b.succeededAmount} />
                        </td>
                        <td className="min-w-48 py-3">
                          <Failures rows={b.failures} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <DataAsOf value={billers.data.dataAsOf} />
        </>
      )}
    </Card>
  );
}

function Failures({ rows }: { rows: { reason: string; count: number }[] }) {
  return rows.length ? (
    <ul className="space-y-2 text-sm">
      {rows.map((r) => (
        <li key={r.reason} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 break-words">{failureLabel(r.reason)}</span>
          <strong className="shrink-0 tabular-nums">{r.count}</strong>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-gray-500">Không có giao dịch thất bại.</p>
  );
}

function DailyKindSummary({ rows }: { rows: DailyReportDto['byKind'] }) {
  return (
    <>
      <ul className="divide-y divide-gray-100 md:hidden">
        {rows.map((r) => (
          <li key={`${r.kind}-${r.status}`} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium">{ACTIVITY_KIND_LABEL[r.kind]}</span>
              <MoneyText amount={r.amount} className="text-sm font-semibold" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <Badge tone={r.status === 'COMPLETED' ? 'success' : 'danger'}>
                {r.status === 'COMPLETED' ? 'Thành công' : 'Thất bại'}
              </Badge>
              <span className="text-xs text-gray-500">
                {r.count} giao dịch{r.status === 'FAILED' ? ' · giá trị yêu cầu' : ''}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Số lượng và số tiền theo loại và trạng thái giao dịch</caption>
          <thead>
            <tr className="border-b border-gray-200">
              <th className="py-3 pr-4">Loại</th>
              <th className="pr-4">Trạng thái</th>
              <th className="pr-4 text-right">Số lượng</th>
              <th className="text-right">Tổng tiền</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.kind}-${r.status}`} className="border-b border-gray-100">
                <th className="py-3 pr-4 font-normal">{ACTIVITY_KIND_LABEL[r.kind]}</th>
                <td className="pr-4">
                  <Badge tone={r.status === 'COMPLETED' ? 'success' : 'danger'}>
                    {r.status === 'COMPLETED' ? 'Thành công' : 'Thất bại'}
                  </Badge>
                </td>
                <td className="pr-4 text-right tabular-nums">{r.count}</td>
                <td className="whitespace-nowrap text-right">
                  <MoneyText amount={r.amount} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
