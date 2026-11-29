import type { TransactionDto } from '../../api/transaction/types';
import { maskAccountNumber } from '../../shared/format/account-number';
import { formatDateTime } from '../../shared/format/date';
import { formatVnd } from '../../shared/format/money';
import { TXN_KIND_LABEL } from '../../shared/labels/transaction-labels';

export function Receipt({ transaction: t }: { transaction: TransactionDto }) {
  const rows = [
    { label: 'Mã giao dịch', value: t.id },
    { label: 'Thời gian', value: formatDateTime(t.completedAt ?? t.createdAt) },
    { label: 'Loại', value: TXN_KIND_LABEL[t.kind] },
    { label: 'Từ tài khoản', value: t.fromAccountNumber ? maskAccountNumber(t.fromAccountNumber) : '—' },
    ...(t.kind === 'TRANSFER'
      ? [{ label: 'Đến', value: `${t.toMaskedName ?? ''} · ${t.toAccountNumber ?? ''}` }]
      : [{ label: 'Nhà cung cấp', value: t.billerCode ?? '—' }, { label: 'Mã hóa đơn', value: t.billCode ?? '—' }]),
  ];
  return (
    <article className="space-y-4 text-sm">
      <header className="text-center">
        <p className="text-xl font-bold">MiniBank</p>
        <p className="mt-1 font-semibold tracking-wide">BIÊN LAI GIAO DỊCH</p>
      </header>
      <hr className="border-dashed border-slate-400" />
      <dl className="space-y-2">
        {rows.map((r) => (
          <div key={r.label} className="flex justify-between gap-4">
            <dt className="text-slate-500">{r.label}</dt><dd className="break-all text-right">{r.value}</dd>
          </div>
        ))}
      </dl>
      <hr className="border-dashed border-slate-400" />
      <div className="text-center">
        <p className="text-slate-500">Số tiền</p>
        <p className="text-3xl font-bold">{formatVnd(t.amount)}</p>
      </div>
      <hr className="border-dashed border-slate-400" />
      <dl className="space-y-2">
        <div className="flex justify-between gap-4"><dt className="text-slate-500">Nội dung</dt><dd className="text-right">{t.description ?? '—'}</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-slate-500">Trạng thái</dt><dd className="font-semibold">Thành công</dd></div>
      </dl>
      <p className="pt-2 text-center text-xs text-slate-500">
        Biên lai điện tử — có giá trị tra cứu, không thay thế chứng từ ngân hàng.
      </p>
    </article>
  );
}
