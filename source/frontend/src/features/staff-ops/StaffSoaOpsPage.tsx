import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import { getHealthMatrix, getOpsSagas, resetCircuitBreaker, runRecoveryJob } from '../../api/ops/endpoints';
import type { OpsService, SagaMonitorItem } from '../../api/ops/types';
import type { TxnStatus } from '../../api/transaction/types';
import { TXN_KIND_LABEL, TXN_STATUS_LABEL, TXN_STATUS_TONE, FAILURE_REASON_LABEL } from '../../shared/labels/transaction-labels';
import type { FailureReason } from '../../api/transaction/types';
import { formatDateTime } from '../../shared/format/date';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Badge, type BadgeTone } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { MoneyText } from '../../shared/ui/MoneyText';
const SERVICE_LABELS: Record<OpsService, string> = { identity: 'Định danh', account: 'Tài khoản', transaction: 'Giao dịch', payment: 'Thanh toán', report: 'Báo cáo' };
const BREAKER_LABEL = { CLOSED: 'Đóng', OPEN: 'Mở', HALF_OPEN: 'Thăm dò' };
const BREAKER_TONE: Record<string, BadgeTone> = { CLOSED: 'success', OPEN: 'danger', HALF_OPEN: 'warning' };
const STATUS_LABEL: Record<string, string> = { ...TXN_STATUS_LABEL, FUNDS_HELD: 'Đã giữ tiền', PENDING: 'Mới tạo', COMPENSATED: 'Đã hoàn tác', ROLLED_BACK: 'Đã hoàn tác' };
const statusLabel = (s: string) => STATUS_LABEL[s] ?? 'Chưa xác định';
function statusTone(s: string): BadgeTone { return TXN_STATUS_TONE[s as TxnStatus] ?? (['COMPENSATED', 'ROLLED_BACK'].includes(s) ? 'danger' : 'neutral'); }
export function StaffSoaOpsPage() {
 const [auto, setAuto] = useState(true);
 const [kind, setKind] = useState<'' | 'TRANSFER' | 'BILL_PAYMENT'>('');
 const [showAll, setShowAll] = useState(false);
 const [expanded, setExpanded] = useState<string | null>(null);
 const qc = useQueryClient();
 const toast = useToast();
 const health = useQuery({ queryKey: ['ops', 'health'], queryFn: getHealthMatrix, refetchInterval: auto ? 10000 : false });
 const sagas = useQuery({ queryKey: ['ops', 'sagas', kind], queryFn: () => getOpsSagas({ limit: 25, kind: kind || undefined }), refetchInterval: auto ? 10000 : false });
 const reset = useMutation({ mutationFn: resetCircuitBreaker, onSuccess: () => { toast.success('Đã đặt lại bộ ngắt mạch dịch vụ.'); void qc.invalidateQueries({ queryKey: ['ops', 'health'] }); }, onError: e => toast.error(describeError(e)) });
 const recovery = useMutation({ mutationFn: () => runRecoveryJob(5), onSuccess: result => {
  if (result.skippedBecauseRunning) toast.success('Tác vụ phục hồi đang chạy. Vui lòng chờ kết quả.');
  else if (result.failedIds.length) toast.error(`Đã quét ${result.scanned} giao dịch, phục hồi ${result.recoveredIds.length}; ${result.failedIds.length} giao dịch chưa phục hồi được.`);
  else toast.success(`Đã quét ${result.scanned} giao dịch, phục hồi ${result.recoveredIds.length} giao dịch.`);
  for (const queryKey of [['ops'], ['transactions'], ['accounts'], ['reports'], ['dashboard'], ['daily-transfer-limit']]) void qc.invalidateQueries({ queryKey });
 }, onError: e => toast.error(describeError(e)) });
 const d = health.data;
 const summary = sagas.data?.summary;
 return <>
 <PageHeader title="Giám sát SOA & Saga" subtitle="Theo dõi dịch vụ, hàng đợi và tiến trình giao dịch phân tán." />
 <div className="mb-6 flex flex-wrap items-center gap-3"><p className="text-xs text-gray-500">Kiểm tra lúc: {d ? formatDateTime(d.checkedAt) : 'chưa có dữ liệu'}</p>{d?.requestId && <span className="max-w-full break-all rounded bg-gray-100 px-2 py-1 text-xs" title="Mã truy vết yêu cầu">X-Request-Id: {d.requestId}</span>}<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)}/>Tự làm mới mỗi 10 giây</label><Button variant="secondary" loading={health.isFetching || sagas.isFetching} onClick={() => { void health.refetch(); void sagas.refetch(); }}><RefreshCw className="size-4"/>Làm mới</Button></div>
 <section className="space-y-4"><h2 className="text-lg font-semibold">Ma trận trạng thái dịch vụ & bộ ngắt mạch</h2>
 {health.isError && <ErrorState error={health.error} onRetry={() => void health.refetch()}/>}
 {!d && health.isPending && <p role="status">Đang kiểm tra các dịch vụ…</p>}
 {d && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{(['identity', 'account', 'transaction', 'payment', 'report'] as const).map(service => {
 const item = d.services.find(s => s.service === service);
 return <article key={service} className="workspace-section"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{SERVICE_LABELS[service]}</h3>{item ? <HealthBadge up={item.status === 'UP'}/> : <Badge tone="warning">Chưa có dữ liệu</Badge>}</div>{item && <><dl className="mt-4 space-y-3 text-sm"><Metric label="Độ trễ" value={`${item.latencyMs} ms`}/><div className="flex flex-wrap justify-between gap-2"><dt className="text-gray-500">Bộ ngắt mạch</dt><dd title={item.breakerState}><Badge tone={BREAKER_TONE[item.breakerState]}>{BREAKER_LABEL[item.breakerState]}</Badge></dd></div><Metric label="Lỗi liên tiếp" value={item.consecutiveFailures}/>{item.openedAt && <Metric label="Ngắt từ" value={formatDateTime(item.openedAt)}/>} {item.nextProbeAt && <Metric label="Thăm dò tiếp theo" value={formatDateTime(item.nextProbeAt)}/>}</dl>{item.lastError && <p className="mt-3 text-xs text-warning">Lần kiểm tra gần nhất ghi nhận lỗi kết nối.</p>}{item.breakerState !== 'CLOSED' && <Button variant="secondary" className="mt-4 w-full" disabled={reset.isPending} onClick={() => reset.mutate(service)}>Đặt lại bộ ngắt mạch</Button>}</>}</article>;
 })}<article className="workspace-section"><div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Hàng đợi RabbitMQ</h3><HealthBadge up={d.rabbitmq.status === 'UP'}/></div><p className="mt-2 font-mono text-xs text-gray-500">{d.rabbitmq.queue}</p><dl className="mt-4 space-y-3 text-sm"><Metric label="Chờ nhận" value={d.rabbitmq.messagesReady}/><Metric label="Chưa xác nhận" value={d.rabbitmq.messagesUnacknowledged}/><Metric label="Tiến trình nhận tin" value={d.rabbitmq.consumers}/><Metric label="Tổng số tin" value={d.rabbitmq.messages}/><Metric label="Độ trễ" value={`${d.rabbitmq.latencyMs} ms`}/></dl></article></div>}
 </section>
 <section className="workspace-section mt-7"><h2 className="text-lg font-semibold">Theo dõi chuỗi Saga & phục hồi</h2><p className="mt-1 text-xs text-gray-500">Thống kê theo tối đa 25 giao dịch của bộ lọc hiện tại.</p>
 <dl className="my-5 grid grid-cols-2 gap-4 border-y border-gray-200 py-5 lg:grid-cols-4">{[['Tổng giao dịch', summary?.total], ['Hoàn tất', summary?.completed], ['Đang xử lý', summary?.inProgress], ['Thất bại / Hoàn tác', summary?.failed]].map(([label, value]) => <div key={label}><dt className="text-xs text-gray-500">{label}</dt><dd className="mt-2 text-2xl font-semibold tabular-nums">{value ?? '—'}</dd></div>)}</dl>
 <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><label className="text-sm font-medium">Loại giao dịch<select className="mt-1 block h-12 rounded-lg border border-gray-300 bg-gray-50 px-3" value={kind} onChange={e => { setKind(e.target.value as typeof kind); setShowAll(false); setExpanded(null); }}><option value="">Tất cả</option><option value="BILL_PAYMENT">Thanh toán hóa đơn</option><option value="TRANSFER">Chuyển tiền</option></select></label><Button title="RecoveryJob" loading={recovery.isPending} onClick={() => recovery.mutate()}>Chạy phục hồi ngay</Button></div>
 {sagas.isError && <ErrorState error={sagas.error} onRetry={() => void sagas.refetch()}/>}
 {sagas.isPending ? <p role="status">Đang tải tiến trình giao dịch…</p> : sagas.data && !sagas.data.items.length ? <p className="py-8 text-gray-500">Chưa có giao dịch phù hợp với bộ lọc.</p> : sagas.data && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Mã giao dịch', 'Loại', 'Số tiền', 'Trạng thái', 'Tiến trình Saga', 'Thời điểm'].map(h => <th key={h} className="whitespace-nowrap px-3 py-3">{h}</th>)}</tr></thead><tbody>{sagas.data.items.slice(0, showAll ? 25 : 10).map(t => <Fragment key={t.id}><tr className="border-b border-gray-100 hover:bg-gray-50"><td className="align-middle px-3 py-4"><button className="flex min-h-11 items-center gap-2 text-brand-600" aria-expanded={expanded === t.id} aria-controls={`saga-${t.id}`} onClick={() => setExpanded(expanded === t.id ? null : t.id)}>{expanded === t.id ? <ChevronDown className="size-4"/> : <ChevronRight className="size-4"/>}<span className="font-mono" title={t.id}>{t.id.slice(0,8)}</span><span className="sr-only">Chi tiết chuỗi giao dịch {t.id}</span></button></td><td className="align-middle px-3 py-4">{TXN_KIND_LABEL[t.kind]}</td><td className="align-middle whitespace-nowrap px-3 py-4"><MoneyText amount={t.amount}/></td><td className="align-middle px-3 py-4"><Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge></td><td className="align-middle whitespace-nowrap px-3 py-4">{t.steps.length} bước<p className="mt-1 text-xs text-gray-500">{t.durationMs} ms</p></td><td className="align-middle whitespace-nowrap px-3 py-4 text-xs">{formatDateTime(t.createdAt)}</td></tr><tr id={`saga-${t.id}`} hidden={expanded !== t.id}><td colSpan={6} className="align-middle bg-gray-50 p-5"><SagaDetail item={t}/></td></tr></Fragment>)}</tbody></table></div>}
 {sagas.data && sagas.data.items.length > 10 && <Button variant="ghost" className="mt-3" aria-expanded={showAll} onClick={() => { setShowAll(!showAll); setExpanded(null); }}>{showAll ? 'Thu gọn (10 giao dịch)' : `Xem thêm (${sagas.data.items.length} giao dịch)`}</Button>}
 </section></>;
}
function HealthBadge({ up }: { up: boolean }) { return <Badge tone={up ? 'success' : 'danger'}><span aria-hidden="true" className={`mr-1.5 size-1.5 rounded-full ${up ? 'bg-credit' : 'bg-debit'}`}/>{up ? 'Hoạt động' : 'Gián đoạn'}</Badge>; }
function Metric({ label, value }: { label: string; value: string | number }) { return <div className="flex flex-wrap justify-between gap-2"><dt className="text-gray-500">{label}</dt><dd className="min-w-0 break-all tabular-nums">{value}</dd></div>; }
function SagaDetail({ item: t }: { item: SagaMonitorItem }) {
 return <div className="space-y-5"><dl className="grid gap-3 text-xs sm:grid-cols-2"><Metric label="Mã giao dịch đầy đủ" value={t.id}/><Metric label="Mã giữ tiền" value={t.holdId ?? 'Chưa có'}/><Metric label="Mã thanh toán" value={t.paymentId ?? 'Chưa có'}/><Metric label="Tài khoản nguồn" value={t.fromAccountId}/>{t.toAccountId && <Metric label="Tài khoản nhận" value={t.toAccountId}/>} {t.billerCode && <Metric label="Nhà cung cấp" value={t.billerCode}/>} {t.billReference && <Metric label="Tham chiếu hóa đơn" value={t.billReference}/>}</dl>{t.failureReason && <p className="text-debit">Lý do thất bại: {FAILURE_REASON_LABEL[t.failureReason as FailureReason] ?? 'Giao dịch không hoàn tất; cần kiểm tra nhật ký dịch vụ.'}</p>}
 {!t.steps.length ? <p className="text-gray-500">Chưa ghi nhận bước xử lý.</p> : <ol aria-label="Các bước xử lý Saga" className="flex items-stretch overflow-x-auto pb-2">{t.steps.map((step, index) => <li key={step.id} className="relative min-w-56 flex-1 border-t-2 border-gray-300 px-4 pt-4"><span className="absolute -top-1.5 left-4 size-2.5 rounded-full bg-brand-600"/>{index < t.steps.length - 1 && <span aria-hidden="true" className="absolute -right-1.5 -top-3 bg-gray-50 text-gray-500">→</span>}<p className="font-medium">{step.fromStatus ? statusLabel(step.fromStatus) : 'Khởi tạo'} → {statusLabel(step.toStatus)}</p><p className="mt-1 break-all font-mono text-xs text-gray-500">{step.fromStatus ?? '∅'} → {step.toStatus}</p><div className="mt-2 flex flex-wrap items-center gap-2"><span title={step.actor}><Badge tone={step.actor === 'RECOVERY_JOB' ? 'warning' : 'neutral'}>{step.actor === 'RECOVERY_JOB' ? 'Tác vụ phục hồi' : step.actor === 'BILL_PAYMENT_SAGA' ? 'Điều phối thanh toán' : step.actor === 'REQUEST' ? 'Yêu cầu giao dịch' : 'Điều phối giao dịch'}</Badge></span><time dateTime={step.createdAt} className="text-xs text-gray-500">{formatDateTime(step.createdAt)}</time></div>{step.note && <p className="mt-2 text-xs text-gray-500">Ghi chú: {step.note}</p>}</li>)}</ol>}</div>;
}
