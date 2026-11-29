import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { beneficiaryApi } from '../../api/account/endpoints';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { EmptyState } from '../../shared/ui/EmptyState';
import { ErrorState } from '../../shared/ui/ErrorState';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Spinner } from '../../shared/ui/Spinner';
import { AddBeneficiaryDialog } from './AddBeneficiaryDialog';
import { BENEFICIARIES_QUERY_KEY, MAX_BENEFICIARIES } from './beneficiary-queries';
import { BeneficiaryRow } from './BeneficiaryRow';

export function BeneficiariesPage() {
  const [adding, setAdding] = useState(false);
  const beneficiaries = useQuery({ queryKey: BENEFICIARIES_QUERY_KEY, queryFn: beneficiaryApi.list });
  if (beneficiaries.isPending) return <Spinner />;
  if (beneficiaries.isError) return <ErrorState error={beneficiaries.error} onRetry={() => void beneficiaries.refetch()} />;
  return <><PageHeader title="Danh bạ người nhận" subtitle={`${beneficiaries.data.length}/${MAX_BENEFICIARIES}`}
    actions={<Button disabled={beneficiaries.data.length >= MAX_BENEFICIARIES} onClick={() => setAdding(true)}>Thêm người nhận</Button>} />
    {adding && <AddBeneficiaryDialog inline open onClose={() => setAdding(false)} />}
    <Card>{beneficiaries.data.length === 0 ? <EmptyState title="Chưa có người nhận nào" description="Thêm số tài khoản và tên gợi nhớ để chuyển tiền lần sau." />
      : beneficiaries.data.map((beneficiary) => <BeneficiaryRow key={beneficiary.id} beneficiary={beneficiary} />)}</Card>
    </>;
}
