import { useEffect, useState } from 'react';
import type { TransactionsQuery, TxnKind, TxnStatus } from '../../api/transaction/types';
import { TXN_KIND_LABEL } from '../../shared/labels/transaction-labels';
import { Button } from '../../shared/ui/Button';
import { TextField } from '../../shared/ui/TextField';
import { UUID_PATTERN } from './monitor.constants';

const STATUSES: TxnStatus[] = ['PENDING', 'FUNDS_HELD', 'PAYMENT_CONFIRMED', 'COMPENSATING', 'COMPLETED', 'FAILED'];
// Customer-facing labels merge PENDING and FUNDS_HELD; staff filtering needs each step distinct.
const STATUS_FILTER_LABEL: Record<TxnStatus, string> = {
  PENDING: 'Mới tạo', FUNDS_HELD: 'Đã giữ tiền', PAYMENT_CONFIRMED: 'Đang hoàn tất', COMPENSATING: 'Đang hoàn tiền', COMPLETED: 'Thành công', FAILED: 'Thất bại',
};
const KINDS: TxnKind[] = ['TRANSFER', 'BILL_PAYMENT'];
const SELECT_CLASS = 'mt-1 block h-12 w-full min-w-0 rounded-lg border border-gray-300 bg-gray-50 px-3 text-sm text-ink outline-none focus:border-brand-600 focus:bg-white focus:ring-1 focus:ring-brand-600';

export function MonitorFilters({ value, onChange }: { value: TransactionsQuery; onChange: (query: TransactionsQuery) => void }) {
  const set = (patch: Partial<TransactionsQuery>) => onChange({ ...value, ...patch });
  return (
    <div className="staff-filter-layout">
      <div className="staff-filter-fields">
      <UuidField label="Mã giao dịch" value={value.id} onCommit={(id) => set({ id })} />
      <UuidField label="Mã khách hàng" value={value.userId} onCommit={(userId) => set({ userId })} />
      <label className="text-sm">Loại
        <select className={SELECT_CLASS} value={value.kind ?? ''} onChange={(e) => set({ kind: (e.target.value || undefined) as TxnKind | undefined })}>
          <option value="">Tất cả</option>
          {KINDS.map((k) => <option key={k} value={k}>{TXN_KIND_LABEL[k]}</option>)}
        </select>
      </label>
      <label className="text-sm">Trạng thái
        <select className={SELECT_CLASS} value={value.status ?? ''} onChange={(e) => set({ status: (e.target.value || undefined) as TxnStatus | undefined })}>
          <option value="">Tất cả</option>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_FILTER_LABEL[s]}</option>)}
        </select>
      </label>
      <TextField label="Từ ngày" type="date" lang="vi" value={value.from ?? ''} max={value.to} onChange={(e) => set({ from: e.target.value || undefined })} />
      <TextField label="Đến ngày" type="date" lang="vi" value={value.to ?? ''} min={value.from} onChange={(e) => set({ to: e.target.value || undefined })} />
      </div>
      <Button variant="secondary" className="staff-filter-reset" onClick={() => onChange({})}>Xóa lọc</Button>
    </div>
  );
}

function UuidField({ label, value, onCommit }: { label: string; value?: string; onCommit: (value: string | undefined) => void }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  const trimmed = text.trim();
  const invalid = trimmed !== '' && !UUID_PATTERN.test(trimmed);
  const commit = () => { if (!invalid && (trimmed || undefined) !== value) onCommit(trimmed || undefined); };
  return (
    <TextField label={label} className="w-full min-w-0" value={text} error={invalid ? 'Mã không hợp lệ' : undefined}
      onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />
  );
}
