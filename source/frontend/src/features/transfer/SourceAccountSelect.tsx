import type { AccountDto } from '../../api/account/types';
import { formatVnd } from '../../shared/format/money';

export function SourceAccountSelect({ accounts, value, onChange, error }: {
  accounts: AccountDto[]; value: string; onChange: (id: string) => void; error?: string;
}) {
  return (
    <label className="block text-sm font-medium text-ink">
      Từ tài khoản
      <select className="mt-1 block h-12 w-full rounded-lg border border-gray-300 bg-gray-50 px-3 font-normal"
        value={value} onChange={(event) => onChange(event.target.value)}>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>{a.accountNumber} · khả dụng {formatVnd(a.availableBalance)}</option>
        ))}
      </select>
      {error && <span className="mt-1 block text-sm font-normal text-debit">{error}</span>}
    </label>
  );
}
