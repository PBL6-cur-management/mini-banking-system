import clsx from 'clsx';
import type { TxnKind, TxnStatus } from '../../api/transaction/types';
import { TXN_KIND_LABEL } from '../../shared/labels/transaction-labels';

const KIND_CHIPS: { value?: TxnKind; label: string }[] = [
  { label: 'Tất cả' },
  { value: 'TRANSFER', label: TXN_KIND_LABEL.TRANSFER },
  { value: 'BILL_PAYMENT', label: TXN_KIND_LABEL.BILL_PAYMENT },
];
const STATUS_CHIPS: { value?: TxnStatus; label: string }[] = [
  { label: 'Mọi trạng thái' },
  { value: 'PENDING', label: 'Chờ xử lý' },
  { value: 'FUNDS_HELD', label: 'Đang giữ tiền' },
  { value: 'PAYMENT_CONFIRMED', label: 'Đang hoàn tất' },
  { value: 'COMPENSATING', label: 'Đang giải phóng tiền giữ' },
  { value: 'COMPLETED', label: 'Thành công' },
  { value: 'FAILED', label: 'Thất bại' },
];

export function TransactionFilters({ kind, status, onChange }: {
  kind?: TxnKind;
  status?: TxnStatus;
  onChange: (key: 'kind' | 'status', value: string | undefined) => void;
}) {
  return (
    <div className="space-y-2">
      <ChipGroup chips={KIND_CHIPS} selected={kind} onPick={(v) => onChange('kind', v)} />
      <ChipGroup chips={STATUS_CHIPS} selected={status} onPick={(v) => onChange('status', v)} />
    </div>
  );
}

function ChipGroup({ chips, selected, onPick }: {
  chips: { value?: string; label: string }[];
  selected?: string;
  onPick: (value: string | undefined) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <button key={chip.value ?? 'all'} type="button" aria-pressed={chip.value === selected} onClick={() => onPick(chip.value)}
          className={clsx('min-h-11 rounded-lg border px-4 text-sm',
            chip.value === selected ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-300 bg-white text-ink')}>
          {chip.label}
        </button>
      ))}
    </div>
  );
}
