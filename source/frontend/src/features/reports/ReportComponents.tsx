import type { ReactNode } from 'react';
import { formatDateTime } from '../../shared/format/date';
import { MoneyText } from '../../shared/ui/MoneyText';
import { TextField } from '../../shared/ui/TextField';

export const SELECT_CLASS = 'mt-1 h-12 w-full rounded-lg border border-gray-300 bg-gray-50 px-3 text-sm';
export function DataAsOf({ value }: { value: string | null }) {
  return (
    <p className="mt-4 text-xs text-gray-500">
      Số liệu cập nhật đến: {value ? formatDateTime(value) : 'chưa nhận giao dịch'}. Số liệu có thể trễ vài giây.
    </p>
  );
}
export function ReportStat({ label, amount, children }: { label: string; amount: number; children?: ReactNode }) {
  return (
    <div>
      <p className="text-sm text-gray-500">{label}</p>
      <MoneyText amount={amount} className="mt-2 block break-words text-xl font-semibold" />
      {children}
    </div>
  );
}
export function DateRange({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
}) {
  return (
    <>
      <TextField label="Từ ngày" type="date" required value={from} onChange={(e) => onFrom(e.target.value)} />
      <TextField label="Đến ngày" type="date" required value={to} min={from} onChange={(e) => onTo(e.target.value)} />
    </>
  );
}
export function DailyFlowChart({ rows }: { rows: { date: string; in: number; out: number }[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.in, r.out]));
  const populated = rows.filter((r) => r.in !== 0 || r.out !== 0);
  return (
    <figure aria-label="Biểu đồ thu chi theo ngày">
      <figcaption className="mb-4 flex flex-wrap items-center gap-4 text-sm">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-brand-600" />
          Tiền vào
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm bg-gray-400" />
          Tiền ra
        </span>
      </figcaption>
      <div
        className="flex w-full items-end gap-px border-b border-gray-200 pt-3"
        role="img"
        aria-label="Thu chi theo mọi ngày trong tháng. Nhãn ngày được giãn cách theo tuần, kèm ngày đầu và cuối kỳ; số tiền của tất cả ngày có giao dịch được liệt kê trong bảng ngay bên dưới."
      >
        {rows.map((r, index) => {
          const labeled = index === 0 || index === rows.length - 1 || (index % 7 === 0 && rows.length - 1 - index >= 4);
          return (
            <div key={r.date} className="min-w-0 flex-1 text-center">
              <div className="flex h-32 items-end justify-center gap-px">
                <span
                  className="w-2/5 rounded-t bg-brand-600"
                  style={{ height: `${(r.in / max) * 100}%`, minHeight: r.in ? 3 : 0 }}
                />
                <span
                  className="w-2/5 rounded-t bg-gray-400"
                  style={{ height: `${(r.out / max) * 100}%`, minHeight: r.out ? 3 : 0 }}
                />
              </div>
              <span className={`block h-5 text-[9px] ${r.in || r.out ? 'font-semibold text-ink' : 'text-gray-500'}`}>
                {labeled ? Number(r.date.slice(-2)) : ''}
              </span>
            </div>
          );
        })}
      </div>
      {populated.length > 0 ? (
        <div className="mt-5">
          <table className="w-full text-xs">
            <caption className="mb-2 text-left text-sm font-medium">Các ngày có giao dịch</caption>
            <thead>
              <tr>
                <th className="py-2 text-left">Ngày</th>
                <th className="text-right">Tiền vào</th>
                <th className="text-right">Tiền ra</th>
              </tr>
            </thead>
            <tbody>
              {populated.map((r) => (
                <tr key={r.date} className="border-b border-gray-100">
                  <th className="py-3 text-left font-normal tabular-nums">
                    {r.date.slice(8)}/{r.date.slice(5, 7)}
                  </th>
                  <td className="text-right">
                    <MoneyText amount={r.in} />
                  </td>
                  <td className="text-right">
                    <MoneyText amount={r.out} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-gray-500">Chưa có thu chi trong tháng.</p>
      )}
    </figure>
  );
}
