import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { paymentApi } from '../../api/payment/endpoints';
import type { SavedBillDto } from '../../api/payment/types';
import { TXN_MAX_AMOUNT, TXN_MIN_AMOUNT } from '../../api/transaction/limits';
import { PATHS } from '../../app/paths';
import { describeError } from '../../shared/errors/error-messages';
import { formatDateTime } from '../../shared/format/date';
import { BILLER_CATEGORY_LABEL, BILL_STATUS_LABEL } from '../../shared/labels/payment-labels';
import { Alert } from '../../shared/ui/Alert';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyText } from '../../shared/ui/MoneyText';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { TextField } from '../../shared/ui/TextField';
import { ACCOUNTS_QUERY_KEY } from '../accounts/account-queries';
import { SourceAccountSelect } from '../transfer/SourceAccountSelect';
import { ConfirmBillPaymentDialog, type PaymentDraft } from './ConfirmBillPaymentDialog';
import { BILLS_QUERY_KEY, BILLERS_QUERY_KEY, MAX_SAVED_BILLS, PAYMENT_ERRORS, SAVED_BILLS_QUERY_KEY } from './payment-queries';
import { SaveBillDialog } from './SaveBillDialog';

export function BillsPage() {
  const [billerCode, setBillerCode] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [search, setSearch] = useState<{ billerCode: string; customerCode: string } | null>(null);
  const [accountId, setAccountId] = useState('');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<PaymentDraft | null>(null);
  const billers = useQuery({ queryKey: BILLERS_QUERY_KEY, queryFn: paymentApi.billers });
  const saved = useQuery({ queryKey: SAVED_BILLS_QUERY_KEY, queryFn: paymentApi.saved });
  const accounts = useQuery({ queryKey: ACCOUNTS_QUERY_KEY, queryFn: accountApi.list });
  const active = accounts.data?.filter((a) => a.status === 'ACTIVE') ?? [];
  const source = active.find((a) => a.id === accountId) ?? active[0];
  const lookup = useQuery({ queryKey: [...BILLS_QUERY_KEY, search], queryFn: () => paymentApi.lookup(search!.billerCode, search!.customerCode), enabled: !!search });
  const selectedBiller = billerCode || billers.data?.[0]?.code || '';
  const alreadySaved = saved.data?.some((s) => s.billerCode === lookup.data?.billerCode && s.customerCode === lookup.data?.customerCode);
  function selectSaved(s: SavedBillDto) { setSaving(false); setBillerCode(s.billerCode); setCustomerCode(s.customerCode); setSearch({ billerCode: s.billerCode, customerCode: s.customerCode }); }
  return <>
    <PageHeader title="Thanh toán hóa đơn" subtitle="Tra cứu điện, nước, internet và thanh toán từng hóa đơn." />
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="space-y-5">
        <Card><h2 className="mb-4 font-semibold">Tra cứu hóa đơn</h2>
          {billers.isPending ? <Spinner /> : billers.isError ? <ErrorState error={billers.error} onRetry={() => void billers.refetch()} /> :
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setSaving(false); setSearch({ billerCode: selectedBiller, customerCode: customerCode.trim() }); }}>
              <label className="block text-sm font-medium">Nhà cung cấp<select required value={selectedBiller} onChange={(e) => setBillerCode(e.target.value)} className="mt-1 h-12 w-full rounded-lg border border-gray-300 bg-gray-50 px-3">
                {billers.data.map((b) => <option key={b.code} value={b.code}>{b.name} · {BILLER_CATEGORY_LABEL[b.category]}</option>)}
              </select></label>
              <TextField label="Mã khách hàng" value={customerCode} required onChange={(e) => setCustomerCode(e.target.value)} />
              <Button type="submit" disabled={!selectedBiller || !customerCode.trim()} loading={lookup.isFetching}>Tra cứu</Button>
            </form>}
        </Card>
        <Card><h2 className="mb-3 font-semibold">Hóa đơn đã lưu <span className="text-sm font-normal text-gray-500">{saved.data?.length ?? 0}/{MAX_SAVED_BILLS}</span></h2>
          {saved.isPending ? <Spinner /> : saved.isError ? <ErrorState error={saved.error} onRetry={() => void saved.refetch()} /> : !saved.data.length ?
            <EmptyState title="Chưa lưu hóa đơn" description="Tra cứu mã khách hàng, sau đó chọn Lưu hóa đơn để dùng lần sau." /> :
            <ul className="divide-y divide-gray-100">{saved.data.map((s) => <SavedBillRow key={s.id} bill={s} onSelect={() => selectSaved(s)} />)}</ul>}
        </Card>
      </div>
      <div>
        {!search ? <Card><EmptyState title="Tra cứu để xem hóa đơn" description="Chọn nhà cung cấp và nhập mã khách hàng trên hóa đơn của bạn." /></Card> :
          lookup.isPending ? <Card><Spinner /></Card> : lookup.isError ? <Alert tone="error">{describeError(lookup.error, PAYMENT_ERRORS)} <Button variant="ghost" onClick={() => void lookup.refetch()}>Thử lại</Button></Alert> :
          <Card>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">{lookup.data.customerName}</h2><p className="break-all text-sm text-gray-500">{lookup.data.billerCode} · {lookup.data.customerCode}</p></div>
              <Button variant="secondary" disabled={saved.isPending || saved.isError || alreadySaved || (saved.data?.length ?? 0) >= MAX_SAVED_BILLS} onClick={() => setSaving(!saving)}>{alreadySaved ? 'Đã lưu' : 'Lưu hóa đơn'}</Button></div>
            {saving && <SaveBillDialog lookup={lookup.data} onClose={() => setSaving(false)} />}
            {accounts.isPending ? <Spinner /> : accounts.isError ? <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} /> : source ?
              <SourceAccountSelect accounts={active} value={source.id} onChange={setAccountId} /> :
              <Alert tone="warning">Bạn cần tài khoản đang hoạt động để thanh toán. <Link className="underline" to={PATHS.accounts}>Xem tài khoản</Link></Alert>}
            {!lookup.data.bills.length ? <EmptyState title="Chưa có hóa đơn" /> : <ul className="mt-5 divide-y divide-gray-100">{lookup.data.bills.map((bill) => {
              const problem = bill.status === 'PAID' ? null : bill.amount < TXN_MIN_AMOUNT || bill.amount > TXN_MAX_AMOUNT ? 'Số tiền vượt hạn mức thanh toán.' : source && source.availableBalance < bill.amount ? 'Số dư khả dụng không đủ.' : null;
              return <li key={bill.billCode} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div><p className="break-all font-medium">{bill.billCode}</p><p className="text-sm text-gray-500">Kỳ {bill.period}</p><Badge tone={bill.status === 'PAID' ? 'success' : 'warning'}>{BILL_STATUS_LABEL[bill.status]}</Badge>
                  {bill.paidAt && <p className="mt-1 text-xs text-gray-500">Thanh toán lúc {formatDateTime(bill.paidAt)}</p>}
                  {problem && <p className="mt-1 text-sm text-debit">{problem}</p>}</div>
                <div className="flex flex-col items-end gap-2"><MoneyText amount={bill.amount} className="font-semibold" />
                  {bill.status === 'UNPAID' && <Button disabled={!source || !!problem || accounts.isError} onClick={() => { if (source) setDraft({ source, bill, lookup: lookup.data }); }}>Thanh toán</Button>}</div>
              </li>;
            })}</ul>}
          </Card>}
      </div>
    </div>
    {draft && <ConfirmBillPaymentDialog draft={draft} onBack={() => setDraft(null)} />}
  </>;
}

function SavedBillRow({ bill, onSelect }: { bill: SavedBillDto; onSelect: () => void }) {
  const [removing, setRemoving] = useState(false);
  const qc = useQueryClient();
  const remove = useMutation({ mutationFn: () => paymentApi.remove(bill.id), onSuccess: () => { setRemoving(false); void qc.invalidateQueries({ queryKey: SAVED_BILLS_QUERY_KEY }); } });
  return <li className="py-3">
    <button type="button" className="w-full rounded text-left hover:text-brand-600" onClick={onSelect}><span className="block font-medium">{bill.nickname}</span><span className="block break-all text-xs text-gray-500">{bill.billerCode} · {bill.customerCode} · {bill.customerName}</span><span className="text-sm text-brand-600">{bill.unpaidCount} hóa đơn chưa thanh toán</span></button>
    <Button variant="ghost" className="mt-1 h-8 px-0 text-xs" onClick={() => setRemoving(true)} aria-label={`Xóa ${bill.nickname}`}>Xóa</Button>
    {remove.isError && <Alert tone="error">{describeError(remove.error)}</Alert>}
    <ConfirmDialog open={removing} title="Xóa hóa đơn đã lưu?" body={<><p>Xóa “{bill.nickname}” khỏi danh sách đã lưu?</p>{remove.isError && <Alert tone="error">{describeError(remove.error)}</Alert>}</>} confirmLabel="Xóa" tone="danger" onConfirm={() => remove.mutateAsync()} onClose={() => setRemoving(false)} />
  </li>;
}
