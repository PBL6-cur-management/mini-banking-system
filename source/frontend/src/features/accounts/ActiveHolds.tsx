import type { ActiveHoldDto } from '../../api/account/types';
import { formatDateTime } from '../../shared/format/date';
import { Alert } from '../../shared/ui/Alert';
import { MoneyText } from '../../shared/ui/MoneyText';

export function ActiveHolds({ holds }: { holds: ActiveHoldDto[] }) {
  if (holds.length === 0) return null;
  return <Alert tone="info"><p>Đang tạm giữ <MoneyText amount={holds.reduce((total, hold) => total + hold.amount, 0)} /></p>
    <ul className="mt-2 space-y-1">{holds.map((hold) => <li key={hold.transactionId} className="flex flex-wrap justify-between gap-3">
      <span>{formatDateTime(hold.createdAt)} · {hold.transactionId}</span><MoneyText amount={hold.amount} /></li>)}</ul></Alert>;
}
