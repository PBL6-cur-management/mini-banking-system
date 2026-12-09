import { useQuery } from '@tanstack/react-query';
import { getDailyTransferLimit } from '../../api/transaction/endpoints';
import { MoneyText } from '../../shared/ui/MoneyText';
import { Button } from '../../shared/ui/Button';
import { useHideAmounts } from '../../shared/privacy/useHideAmounts';
export function DailyLimitMeter() {
 const query = useQuery({ queryKey: ['daily-transfer-limit'], queryFn: getDailyTransferLimit });
 const [hidden] = useHideAmounts();
 const d = query.data;
 return <section className="workspace-section min-w-0"><h2 className="text-lg font-semibold">Hạn mức chuyển tiền hôm nay</h2>
 {query.isError ? <div className="mt-4 text-warning">Chưa tải được hạn mức hôm nay.<Button variant="ghost" onClick={() => void query.refetch()}>Thử lại</Button></div> : !d ? <p className="mt-4" role="status">Đang tải hạn mức…</p> : <>
 <p className="mt-4 text-lg font-semibold"><MoneyText amount={d.usedAmount} /> / <MoneyText amount={d.dailyLimit} /></p>
 <div className="my-4 h-2 overflow-hidden rounded-full bg-gray-100" role={hidden ? undefined : 'progressbar'} aria-label="Hạn mức đã sử dụng" aria-valuemin={hidden ? undefined : 0} aria-valuemax={hidden ? undefined : 100} aria-valuenow={hidden ? undefined : Math.max(0, Math.min(100, d.utilizationPercent))}><div className={`h-full ${d.utilizationPercent >= 80 ? 'bg-warning' : 'bg-brand-600'}`} style={{ width: hidden ? '0%' : `${Math.max(0, Math.min(100, d.utilizationPercent))}%` }} /></div>
 <p className="text-sm">Còn lại: <MoneyText amount={d.remainingAmount} className="font-semibold" /></p><p className="mt-2 text-xs text-gray-500">Tối đa <MoneyText amount={d.perTransactionLimit} /> / lệnh.</p></>}
 </section>;
}
