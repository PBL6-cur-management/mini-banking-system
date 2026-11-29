import { useQuery } from '@tanstack/react-query';
import { beneficiaryApi } from '../../api/account/endpoints';
import { BENEFICIARIES_QUERY_KEY } from '../beneficiaries/beneficiary-queries';

export function BeneficiaryPicker({ onPick }: { onPick: (accountNumber: string) => void }) {
  const list = useQuery({ queryKey: BENEFICIARIES_QUERY_KEY, queryFn: beneficiaryApi.list });
  const active = list.data?.filter((b) => b.accountStatus === 'ACTIVE') ?? [];
  if (!active.length) return null;
  return (
    <label className="block text-sm font-medium text-ink">
      Chọn từ người nhận đã lưu
      <select className="mt-1 block h-11 w-full rounded-lg border border-gray-300 bg-white px-3 font-normal" value=""
        onChange={(event) => { if (event.target.value) onPick(event.target.value); }}>
        <option value="">—</option>
        {active.map((b) => <option key={b.id} value={b.accountNumber}>{b.nickname} · {b.accountNumber}</option>)}
      </select>
    </label>
  );
}
