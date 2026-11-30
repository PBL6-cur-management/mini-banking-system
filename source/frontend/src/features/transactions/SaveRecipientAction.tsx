import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { beneficiaryApi } from '../../api/account/endpoints';
import { PATHS } from '../../app/paths';
import { Button } from '../../shared/ui/Button';
import { AddBeneficiaryDialog } from '../beneficiaries/AddBeneficiaryDialog';
import { BENEFICIARIES_QUERY_KEY } from '../beneficiaries/beneficiary-queries';

/** Mounted only for a completed transfer with a known recipient account. */
export function SaveRecipientAction({ accountNumber }: { accountNumber: string }) {
  const [saving, setSaving] = useState(false);
  const beneficiaries = useQuery({
    queryKey: BENEFICIARIES_QUERY_KEY,
    queryFn: beneficiaryApi.list,
    refetchOnWindowFocus: true,
  });
  const saved = beneficiaries.data?.some((beneficiary) => beneficiary.accountNumber === accountNumber);

  useEffect(() => { if (saved) setSaving(false); }, [saved]);

  if (saved) return <span className="inline-flex flex-wrap items-center gap-2 text-sm">
    <span role="status">Đã lưu người nhận</span>
    <Link to={PATHS.beneficiaries} className="text-brand-600 underline">Quản lý người nhận</Link>
  </span>;

  if (beneficiaries.isError) return <div className="space-y-2 text-sm">
    <p>Chưa kiểm tra được danh bạ người nhận.</p>
    <Button variant="secondary" loading={beneficiaries.isFetching} onClick={() => void beneficiaries.refetch()}>
      Thử lại danh bạ
    </Button>
  </div>;

  return <>
    <Button variant="secondary" disabled={beneficiaries.isPending} onClick={() => setSaving(true)}>
      {beneficiaries.isPending ? 'Đang kiểm tra danh bạ…' : 'Lưu người nhận'}
    </Button>
    {saving && <AddBeneficiaryDialog open onClose={() => setSaving(false)} initialAccountNumber={accountNumber} />}
  </>;
}
