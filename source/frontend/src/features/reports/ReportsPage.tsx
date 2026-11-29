import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { accountApi } from '../../api/account/endpoints';
import { reportApi } from '../../api/report/endpoints';
import type { AccountDto } from '../../api/account/types';
import { describeError } from '../../shared/errors/error-messages';
import { BILLER_LABEL } from '../../shared/labels/payment-labels';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { TextField } from '../../shared/ui/TextField';
import { ACCOUNTS_QUERY_KEY } from '../accounts/account-queries';
import { DailyFlowChart, DataAsOf, DateRange, ReportStat, SELECT_CLASS } from './ReportComponents';
import { monthStart, rangeError, REPORTS_QUERY_KEY, todayVn } from './report-utils';

export function ReportsPage() {
  const today = todayVn();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [accountId, setAccountId] = useState('');
  const accounts = useQuery({ queryKey: ACCOUNTS_QUERY_KEY, queryFn: accountApi.list });
  const validMonth = /^\d{4}-\d{2}$/.test(month) && month <= today.slice(0, 7);
  const monthly = useQuery({ queryKey: [...REPORTS_QUERY_KEY, 'monthly', month, accountId], queryFn: () => reportApi.monthly(month, accountId || undefined), enabled: validMonth });
  return <>
    <PageHeader title="Báo cáo thu chi" subtitle="Theo dõi dòng tiền và tải báo cáo giao dịch của bạn." actions={<Button variant="secondary" disabled={monthly.isFetching || !validMonth} onClick={() => void monthly.refetch()}>Cập nhật</Button>} />
    <Card className="mb-5"><div className="grid gap-4 sm:grid-cols-2"><TextField type="month" label="Tháng báo cáo" value={month} max={today.slice(0, 7)} onChange={(e) => setMonth(e.target.value)} error={!validMonth ? 'Chọn tháng hiện tại hoặc trước đó.' : undefined} />
      <label className="block text-sm font-medium">Tài khoản<select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={SELECT_CLASS}><option value="">Tất cả tài khoản</option>{accounts.data?.map((a) => <option key={a.id} value={a.id}>{a.accountNumber}</option>)}</select></label></div>
      {accounts.isError && <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />}
    </Card>
    {!validMonth ? null : monthly.isPending ? <Spinner /> : monthly.isError ? <ErrorState error={monthly.error} onRetry={() => void monthly.refetch()} /> : <div className="space-y-5">
      <Card><div className="grid gap-5 sm:grid-cols-3">
        <ReportStat label="Tổng tiền vào" amount={monthly.data.totalIn}><Comparison current={monthly.data.totalIn} previous={monthly.data.previousMonth.totalIn} /></ReportStat>
        <ReportStat label="Tổng tiền ra" amount={monthly.data.totalOut}><Comparison current={monthly.data.totalOut} previous={monthly.data.previousMonth.totalOut} /></ReportStat>
        <ReportStat label="Chênh lệch thu chi" amount={monthly.data.net}><p className="mt-1 text-xs text-gray-500">{monthly.data.failedCount} giao dịch thất bại</p></ReportStat>
      </div><DataAsOf value={monthly.data.dataAsOf} /></Card>
      <Card><h2 className="mb-4 font-semibold">Thu chi theo ngày · {month}</h2><DailyFlowChart rows={monthly.data.daily} /></Card>
      <Card><h2 className="mb-4 font-semibold">Chi tiết thu chi</h2><dl className="grid gap-3 text-sm sm:grid-cols-2">
        <Breakdown label="Nhận chuyển khoản" amount={monthly.data.inBreakdown.transferIn} /><Breakdown label="Chuyển tiền đi" amount={monthly.data.outBreakdown.transferOut} />
        <Breakdown label="Nạp tại quầy" amount={monthly.data.inBreakdown.deposit} /><Breakdown label="Rút tại quầy" amount={monthly.data.outBreakdown.withdrawal} />
        {monthly.data.outBreakdown.billPayments.map((b) => <Breakdown key={b.billerCode} label={`${BILLER_LABEL[b.billerCode] ?? b.billerCode} · ${b.count} hóa đơn`} amount={b.amount} />)}
      </dl>{!accountId && <p className="mt-4 text-xs text-gray-500">Chuyển tiền giữa các tài khoản của bạn không tính vào tổng thu chi khi xem tất cả tài khoản.</p>}</Card>
    </div>}
    {accounts.data && <ExportReport accounts={accounts.data} />}
  </>;
}

function Comparison({ current, previous }: { current: number; previous: number }) {
  const delta = current - previous;
  return <p className="mt-1 text-xs text-gray-500">{delta > 0 ? 'Tăng' : delta < 0 ? 'Giảm' : 'Không đổi'} {delta !== 0 && <MoneyText amount={Math.abs(delta)} />} so với tháng trước</p>;
}
function Breakdown({ label, amount }: { label: string; amount: number }) {
  return <div className="flex flex-wrap justify-between gap-2 border-b border-gray-100 py-2"><dt>{label}</dt><dd><MoneyText amount={amount} /></dd></div>;
}
function ExportReport({ accounts }: { accounts: AccountDto[] }) {
  const today = todayVn();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [format, setFormat] = useState<'csv' | 'pdf'>('csv');
  const error = rangeError(from, to);
  const download = useMutation({ mutationFn: () => reportApi.exportTransactions({ accountId, from, to }, format) });
  return <Card className="mt-5"><h2 className="mb-2 font-semibold">Xuất báo cáo giao dịch</h2><p className="mb-4 text-sm text-gray-500">Chọn một tài khoản và khoảng ngày tối đa 366 ngày. PDF hỗ trợ tối đa 5.000 dòng.</p>
    {!accounts.length ? <p className="text-sm text-gray-500">Mở tài khoản để sử dụng báo cáo giao dịch.</p> : <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!error && accountId) download.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm font-medium">Tài khoản<select className={SELECT_CLASS} value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.accountNumber}</option>)}</select></label>
        <DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />
        <label className="text-sm font-medium">Định dạng<select value={format} onChange={(e) => setFormat(e.target.value as 'csv' | 'pdf')} className={SELECT_CLASS}><option value="csv">CSV (Excel)</option><option value="pdf">PDF</option></select></label></div>
      {error && <p role="alert" className="text-sm text-debit">{error}</p>}
      {download.isError && <Alert tone="error">{describeError(download.error, { LIMIT_EXCEEDED: 'Báo cáo vượt giới hạn. Rút ngắn khoảng ngày hoặc chọn CSV nếu PDF vượt 5.000 dòng.', ACCOUNT_NOT_FOUND: 'Tài khoản chưa có dữ liệu báo cáo. Hãy thử lại sau khi có giao dịch.' })}</Alert>}
      {download.isSuccess && <Alert tone="success">Đã tải báo cáo giao dịch.</Alert>}
      <Button type="submit" loading={download.isPending} disabled={!!error || !accountId}>Tải báo cáo</Button>
    </form>}
  </Card>;
}
