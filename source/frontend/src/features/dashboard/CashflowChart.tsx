import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getCashflow } from '../../api/report/endpoints';
import { useHideAmounts } from '../../shared/privacy/useHideAmounts';
import { formatVnd } from '../../shared/format/money';
import { formatDateTime } from '../../shared/format/date';
import { MoneyText } from '../../shared/ui/MoneyText';
import { Button } from '../../shared/ui/Button';
const compact = (n: number) => n >= 1e6 ? `${+(n / 1e6).toFixed(1)}Tr` : n >= 1e3 ? `${+(n / 1e3).toFixed(1)}k` : `${Math.round(n)}`;
// Four equal intervals, rounded up to a readable whole-unit step.
function chartCeiling(peak: number) {
 const roughStep = Math.max(1, peak / 4);
 const magnitude = 10 ** Math.floor(Math.log10(roughStep));
 const step = [1, 2, 3, 5, 10].map(n => n * magnitude).find(n => n >= roughStep)!;
 return step * 4;
}
export function CashflowChart() {
 const query = useQuery({ queryKey: ['reports', 'cashflow', 14], queryFn: () => getCashflow() });
 const [hidden] = useHideAmounts();
 const [hover, setHover] = useState<number | null>(null);
 const d = query.data;
 const max = chartCeiling(Math.max(1, ...d?.series.flatMap(p => [p.inflow, p.outflow]) ?? []));
 const point = hover === null ? undefined : d?.series[hover];
 return <section className="workspace-section min-w-0"><h2 className="text-lg font-semibold">Dòng tiền 14 ngày</h2>
 {query.isError ? <div className="mt-4 text-warning"><p>Báo cáo dòng tiền tạm thời chưa sẵn sàng. Các chức năng tài khoản vẫn có thể sử dụng.</p><Button variant="ghost" onClick={() => void query.refetch()}>Thử lại</Button></div> : !d ? <p className="mt-4" role="status">Đang tải dòng tiền…</p> : <>
 <dl className="my-4 flex flex-wrap gap-x-6 gap-y-3 border-b border-gray-100 pb-4">{([['Tổng tiền vào', d.totals.inflow, 'text-credit'], ['Tổng tiền ra', d.totals.outflow, 'text-debit'], ['Ròng 14 ngày', d.totals.net, 'text-ink']] as const).map(([label, value, color]) => <div key={label} className="text-xs"><dt className="text-gray-500">{label}</dt><dd className={`mt-1 text-sm font-semibold ${color}`}><MoneyText amount={value} /></dd></div>)}</dl>
 {d.totals.count > 0 && d.byKind && <p className="mb-4 text-xs text-gray-500">{d.totals.count} giao dịch · {([['Chuyển vào', d.byKind.transferIn], ['Chuyển ra', d.byKind.transferOut], ['Nạp tiền', d.byKind.deposit], ['Rút tiền', d.byKind.withdrawal], ['Hóa đơn', d.byKind.billPayment]] as const).map(([label, amount], index) => <span key={label}>{index > 0 && ' · '}{label}: <MoneyText amount={amount}/></span>)}</p>}
 {hidden ? <p className="py-12 text-center text-gray-500">Số liệu dòng tiền đang được ẩn.</p> : !d.series.length || !d.totals.count ? <p className="py-12 text-center text-gray-500">Chưa có giao dịch trong 14 ngày qua.</p> : <>
 <p className="mb-2 flex gap-4 text-xs"><span className="text-credit">● Tiền vào</span><span className="text-debit">● Tiền ra</span></p>
 <div className="relative"><svg viewBox="0 0 720 240" className="w-full" role="group" aria-label="Biểu đồ tiền vào và tiền ra trong 14 ngày">
 {[0, 1, 2, 3, 4].map(i => <g key={i}><line x1="60" x2="710" y1={20+i*45} y2={20+i*45} stroke="var(--color-gray-200)" strokeDasharray="4 4"/><text x="52" y={24+i*45} textAnchor="end" fontSize="11" fill="var(--color-gray-500)">{compact(max*(4-i)/4)}</text></g>)}
 {d.series.map((p,i) => { const width = 650/d.series.length; const x = 60+i*width; return <g key={p.date} tabIndex={0} role="button" aria-label={`${p.date}: tiền vào ${formatVnd(p.inflow)}, tiền ra ${formatVnd(p.outflow)}, ròng ${formatVnd(p.net)}`} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setHover(i); } if (event.key === 'Escape') setHover(null); }} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)}>
 <rect x={x} y="20" width={width} height="180" fill="transparent"/><rect x={x+width*.18} y={200-p.inflow/max*180} width={width*.27} height={p.inflow/max*180} fill="var(--color-credit)"/><rect x={x+width*.51} y={200-p.outflow/max*180} width={width*.27} height={p.outflow/max*180} fill="var(--color-debit)"/><text x={x+width/2} y="223" textAnchor="middle" fontSize="10" fill="var(--color-gray-500)">{p.label}</text></g>; })}</svg>
 {point && <div role="tooltip" className="pointer-events-none absolute bottom-10 z-10 w-60 max-w-full rounded-lg border border-gray-200 bg-white p-3 text-xs" style={{ left: `clamp(0px, ${(60 + ((hover ?? 0) + .5) * 650 / d.series.length) / 720 * 100}% - 120px, max(0px, 100% - 240px))` }}><p className="mb-2 font-semibold">{point.date.split('-').reverse().join('/')}</p><dl className="space-y-1"><div className="flex justify-between gap-2"><dt>Tiền vào</dt><dd className="text-credit">{formatVnd(point.inflow)}</dd></div><div className="flex justify-between gap-2"><dt>Tiền ra</dt><dd className="text-debit">{formatVnd(point.outflow)}</dd></div><div className="flex justify-between gap-2 border-t border-gray-200 pt-1"><dt>Chênh lệch ròng</dt><dd>{formatVnd(point.net)}</dd></div></dl></div>}</div>
 <div className="mt-2 min-h-8 text-xs text-gray-500" role="status">{point ? <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full bg-brand-50 px-3 py-1 text-ink"><strong>{point.date.split('-').reverse().join('/')}</strong><span>Tiền vào: {formatVnd(point.inflow)}</span><span>Tiền ra: {formatVnd(point.outflow)}</span><span>Chênh lệch ròng: {formatVnd(point.net)}</span></span> : 'Chạm hoặc di chuyển đến một ngày để xem chi tiết.'}</div></>}
 <p className="mt-3 text-xs text-gray-500">Cập nhật đến: {d.dataAsOf ? formatDateTime(d.dataAsOf) : 'chưa nhận giao dịch'}.</p></>}
 </section>;
}
