import { useQuery } from '@tanstack/react-query';
import { beneficiaryApi } from '../../api/account/endpoints';
import { BENEFICIARIES_QUERY_KEY } from '../beneficiaries/beneficiary-queries';

export function BeneficiaryPicker({ onPick, label = 'Chọn từ người nhận đã lưu', showEmpty = false }: { onPick: (accountNumber: string) => void; label?: string; showEmpty?: boolean }) {
  const list = useQuery({ queryKey: BENEFICIARIES_QUERY_KEY, queryFn: beneficiaryApi.list });
  const active = list.data?.filter((b) => b.accountStatus === 'ACTIVE') ?? [];
  if (!active.length && !showEmpty) return null;
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <select className={`mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 font-normal ${showEmpty ? 'h-12' : 'h-11'}`} value="" disabled={!active.length}
        onChange={(event) => { if (event.target.value) onPick(event.target.value); }}>
        <option value="">{active.length ? 'Chọn người nhận' : 'Chưa có người nhận đã lưu'}</option>
        {active.map((b) => <option key={b.id} value={b.accountNumber}>{b.nickname} · {b.accountNumber}</option>)}
      </select>
    </label>
  );
}
