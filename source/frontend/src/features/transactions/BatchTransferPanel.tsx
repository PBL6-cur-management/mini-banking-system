import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Plus, Trash2 } from 'lucide-react';
import { ApiRequestError, NetworkError } from '../../api/client';
import { accountApi } from '../../api/account/endpoints';
import { transactionApi } from '../../api/transaction/endpoints';
import type { TransactionDto } from '../../api/transaction/types';
import { TXN_MIN_AMOUNT, TXN_MAX_AMOUNT, TXN_DESCRIPTION_MAX_LENGTH } from '../../api/transaction/limits';
import { PATHS } from '../../app/paths';
import { newIdempotencyKey } from '../../shared/idempotency';
import { describeError } from '../../shared/errors/error-messages';
import { FAILURE_REASON_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE } from '../../shared/labels/transaction-labels';
import { formatVnd } from '../../shared/format/money';
import { Button } from '../../shared/ui/Button';
import { Badge } from '../../shared/ui/Badge';
import { TextField } from '../../shared/ui/TextField';
import { MoneyInput } from '../../shared/ui/MoneyInput';
import { MoneyText } from '../../shared/ui/MoneyText';
import { Modal } from '../../shared/ui/Modal';
import { ErrorState } from '../../shared/ui/ErrorState';
import { SourceAccountSelect } from '../transfer/SourceAccountSelect';
import { BeneficiaryPicker } from '../transfer/BeneficiaryPicker';
import { useTransaction, transactionQueryKey } from './transaction-queries';
interface Row { key: string; number: string; amount: number; note: string; name?: string }
interface Result { key: string; transaction?: TransactionDto; error?: string; uncertain?: boolean; sending?: boolean; requestId?: string | null }
const emptyRow = (): Row => ({ key: newIdempotencyKey(), number: '', amount: 0, note: '' });
export function BatchTransferPanel() {
 const accounts = useQuery({ queryKey: ['accounts'], queryFn: accountApi.list });
 const active = accounts.data?.filter(a => a.status === 'ACTIVE') ?? [];
 const [sourceId, setSourceId] = useState('');
 const source = active.find(a => a.id === sourceId) ?? active[0];
 const [rows, setRows] = useState<Row[]>(() => [emptyRow(), emptyRow()]);
 const [review, setReview] = useState(false);
 const [checking, setChecking] = useState(false);
 const [running, setRunning] = useState(false);
 const lock = useRef(false);
 const [results, setResults] = useState<Result[]>([]);
 const [error, setError] = useState('');
 const qc = useQueryClient();
 const total = rows.reduce((sum, row) => sum + row.amount, 0);
 const invalid = !source || rows.some(row => !/^\d{10}$/.test(row.number) || row.number === source.accountNumber || !Number.isSafeInteger(row.amount) || row.amount < TXN_MIN_AMOUNT || row.amount > TXN_MAX_AMOUNT) || total > source.availableBalance;
 const update = (key: string, patch: Partial<Row>) => setRows(old => old.map(row => row.key === key ? { ...row, ...patch } : row));
 async function check() {
  if (invalid || lock.current || checking) return;
  setChecking(true); setError('');
  try {
   const checked = await Promise.all(rows.map(async row => {
    const recipient = await accountApi.lookup(row.number);
    if (recipient.status !== 'ACTIVE') throw new Error('inactive');
    return { ...row, name: recipient.maskedName };
   }));
   setRows(checked); setReview(true);
  } catch { setError('Chưa xác minh được tất cả người nhận. Kiểm tra số tài khoản và tình trạng hoạt động rồi thử lại.'); }
  finally { setChecking(false); }
 }
 async function execute() {
  if (lock.current || !source || invalid) return;
  lock.current = true; setRunning(true); setReview(false);
  setResults(rows.map(row => ({ key: row.key })));
  try {
   for (const row of rows) {
    const patch = (value: Result) => setResults(old => old.map(item => item.key === row.key ? value : item));
    patch({ key: row.key, sending: true });
    try {
     const response = await transactionApi.transfer({ fromAccountId: source.id, toAccountNumber: row.number, amount: row.amount, description: row.note || undefined }, row.key);
     qc.setQueryData(transactionQueryKey(response.data.id), response.data);
     patch({ key: row.key, transaction: response.data, requestId: response.requestId });
    } catch (e) {
     const uncertain = e instanceof NetworkError || (e instanceof ApiRequestError && (e.status >= 500 || e.status === 408));
     patch({ key: row.key, uncertain, error: `${describeError(e)}${uncertain ? ' Chưa xác định kết quả. Kiểm tra lịch sử trước khi tạo lệnh mới.' : ''}` });
    }
   }
  } finally {
   setRunning(false);
   for (const queryKey of [['accounts'], ['dashboard'], ['transactions'], ['reports'], ['daily-transfer-limit']]) void qc.invalidateQueries({ queryKey });
  }
 }
 if (accounts.isPending) return <p role="status">Đang tải tài khoản…</p>;
 if (accounts.isError) return <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />;
 if (!source) return <p>Bạn chưa có tài khoản đang hoạt động để chuyển tiền.</p>;
 return <section className="form-sheet space-y-5"><h2 className="text-lg font-semibold">Chuyển tiền cho nhiều người</h2><p className="text-sm text-gray-500">Mỗi lô gồm 2 đến 5 lệnh. Từng lệnh được xử lý riêng theo thứ tự bên dưới.</p>
 <fieldset disabled={checking || running || !!results.length} className="min-w-0 space-y-5">
 <SourceAccountSelect accounts={active} value={source.id} onChange={setSourceId} />
 {rows.map((row, i) => <div key={row.key} className="space-y-3 border-t border-gray-200 pt-3"><div className="flex items-center justify-between"><h3 className="font-semibold">Người nhận {i+1}</h3><Button variant="ghost" className="w-11 px-0 text-gray-500 hover:text-debit" title={rows.length <= 2 ? 'Lô chuyển tiền cần ít nhất 2 người nhận' : 'Xóa người nhận'} aria-label={`Xóa người nhận ${i+1}`} disabled={rows.length <= 2} onClick={() => setRows(old => old.filter(item => item.key !== row.key))}><Trash2 aria-hidden="true" className="size-4"/></Button></div>
 <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-3"><BeneficiaryPicker label="Người nhận đã lưu" showEmpty onPick={number => update(row.key, { number })} /><TextField label="Số tài khoản nhận" inputMode="numeric" maxLength={10} value={row.number} onChange={e => update(row.key, { number: e.target.value.replace(/\D/g, '') })}/><MoneyInput label="Số tiền" value={row.amount} onChange={amount => update(row.key, { amount })} error={row.amount && (row.amount < TXN_MIN_AMOUNT || row.amount > TXN_MAX_AMOUNT) ? `Từ ${formatVnd(TXN_MIN_AMOUNT)} đến ${formatVnd(TXN_MAX_AMOUNT)}` : undefined}/></div><TextField label="Nội dung chuyển tiền" value={row.note} maxLength={TXN_DESCRIPTION_MAX_LENGTH} onChange={e => update(row.key, { note: e.target.value })}/>
 {row.number === source.accountNumber && <p className="text-debit">Không thể chuyển đến chính tài khoản nguồn.</p>}</div>)}
 <Button variant="secondary" disabled={rows.length >= 5} onClick={() => setRows(old => [...old, emptyRow()])}><Plus className="size-4"/>Thêm người nhận</Button></fieldset>
 <div className="rounded-lg bg-gray-50 p-4"><p>{rows.length} người nhận · Tổng tiền: <MoneyText amount={total} className="font-semibold"/></p><p className="mt-1 text-sm text-gray-500">Số dư khả dụng: <MoneyText amount={source.availableBalance}/></p>{total > source.availableBalance && <p role="alert" className="mt-2 text-debit">Tổng tiền vượt số dư khả dụng.</p>}</div>
 {error && <p role="alert" className="text-debit">{error}</p>}
 {!results.length && <div><Button variant="primary" loading={checking} disabled={invalid} aria-describedby={invalid ? 'batch-validation-hint' : undefined} title={invalid ? 'Nhập đủ tài khoản nhận và số tiền hợp lệ, tổng tiền không vượt số dư.' : 'Kiểm tra người nhận trước khi xác nhận'} onClick={() => void check()}>Kiểm tra lô chuyển tiền</Button>{invalid && <p id="batch-validation-hint" className="mt-2 text-xs text-gray-500">Nhập đủ tài khoản nhận 10 chữ số và số tiền trong hạn mức cho mỗi người nhận. Tổng tiền không được vượt số dư khả dụng.</p>}</div>}
 {!!results.length && <div aria-live="polite"><h3 className="mb-3 font-semibold">{running ? 'Đang gửi từng lệnh…' : 'Kết quả lô chuyển tiền'}</h3><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Người nhận', 'Số tiền', 'Kết quả', 'Biên lai'].map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{rows.map(row => <BatchResult key={row.key} row={row} result={results.find(item => item.key === row.key)!}/>)}</tbody></table></div><p className="mt-3 text-xs text-gray-500">Lệnh đang xử lý sẽ tiếp tục cập nhật. Không gửi lại lệnh khi chưa xác định được kết quả.</p>{!running && <Button variant="secondary" className="mt-4" onClick={() => { setRows([emptyRow(), emptyRow()]); setResults([]); setError(''); lock.current = false; }}>Tạo lô mới</Button>}</div>}
 {review && <Modal open title="Xác nhận lô chuyển tiền" onClose={() => setReview(false)}><p>Từ tài khoản {source.accountNumber}</p><ul className="my-4 divide-y divide-gray-200">{rows.map(row => <li key={row.key} className="py-3"><p>{row.name} · {row.number}</p><MoneyText amount={row.amount}/><p className="text-xs text-gray-500">{row.note}</p></li>)}</ul><p className="mb-4 font-semibold">Tổng cộng: <MoneyText amount={total}/></p><div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => setReview(false)}>Quay lại</Button><Button onClick={() => void execute()}>Xác nhận chuyển theo lô</Button></div></Modal>}
 </section>;
}
function BatchResult({ row, result }: { row: Row; result: Result }) {
 return result.transaction ? <TrackedResult row={row} result={result} id={result.transaction.id}/> : <tr className="border-b border-gray-100"><td className="p-3">{row.number}</td><td className="p-3"><MoneyText amount={row.amount}/></td><td className="p-3"><Badge tone={result.uncertain ? 'warning' : result.error ? 'danger' : 'neutral'}>{result.uncertain ? 'Chưa xác định' : result.error ? 'Thất bại' : result.sending ? 'Đang gửi' : 'Chờ gửi'}</Badge>{result.error && <p className="mt-2 max-w-xs text-xs">{result.error}</p>}</td><td className="p-3">{result.uncertain ? <Link to={PATHS.transactions} className="text-brand-600 hover:underline">Kiểm tra lịch sử</Link> : '—'}</td></tr>;
}
function TrackedResult({ row, result, id }: { row: Row; result: Result; id: string }) {
 const query = useTransaction(id);
 const t = query.data ?? result.transaction!;
 const qc = useQueryClient();
 const final = t.status === 'COMPLETED' || t.status === 'FAILED';
 useEffect(() => {
  if (final) for (const queryKey of [['accounts'], ['dashboard'], ['reports'], ['daily-transfer-limit']]) void qc.invalidateQueries({ queryKey });
 }, [final, qc]);
 return <tr className="border-b border-gray-100"><td className="p-3">{row.number}</td><td className="p-3"><MoneyText amount={row.amount}/></td><td className="p-3"><Badge tone={TXN_STATUS_TONE[t.status]}>{TXN_STATUS_LABEL[t.status]}</Badge>{t.failureReason && <p className="mt-2 text-xs">{FAILURE_REASON_LABEL[t.failureReason]}</p>}{query.isError && <p className="mt-2 text-warning">Chưa cập nhật được kết quả.</p>}</td><td className="p-3"><Link className="text-brand-600 hover:underline" to={t.status === 'COMPLETED' ? PATHS.receipt(id) : PATHS.transaction(id)} state={{ requestId: result.requestId }}>{t.status === 'COMPLETED' ? 'Xem biên lai' : 'Theo dõi giao dịch'}</Link></td></tr>;
}
