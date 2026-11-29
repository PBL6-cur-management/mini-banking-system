import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { beneficiaryApi } from '../../api/account/endpoints';
import type { BeneficiaryDto } from '../../api/account/types';
import { PATHS } from '../../app/paths';
import { describeError } from '../../shared/errors/error-messages';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_TONE } from '../../shared/labels/account-labels';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Avatar } from '../../shared/ui/Avatar';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { TRANSFER_PREFILL_PARAM } from '../transfer/transfer-schema';
import { BENEFICIARIES_QUERY_KEY } from './beneficiary-queries';
import { RenameBeneficiaryDialog } from './RenameBeneficiaryDialog';

export function BeneficiaryRow({ beneficiary }: { beneficiary: BeneficiaryDto }) {
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const client = useQueryClient();
  const toast = useToast();
  const remove = useMutation({ mutationFn: () => beneficiaryApi.remove(beneficiary.id), onSuccess: async () => {
    await client.invalidateQueries({ queryKey: BENEFICIARIES_QUERY_KEY }); toast.success('Đã xóa người nhận');
  } });
  return <><div className="flex flex-wrap items-center gap-3 border-b border-gray-100 py-4"><Avatar name={beneficiary.nickname} />
    <div className="min-w-0 flex-1"><p className="font-semibold">{beneficiary.nickname}</p><p className="text-sm text-gray-500">{beneficiary.maskedName} · {beneficiary.accountNumber}</p></div>
    {beneficiary.accountStatus === 'ACTIVE' && <Link className="text-sm font-medium text-brand-600 hover:underline" to={`${PATHS.transfer}?${TRANSFER_PREFILL_PARAM}=${beneficiary.accountNumber}`}>Chuyển tiền</Link>}
    {beneficiary.accountStatus !== 'ACTIVE' && <Badge tone={ACCOUNT_STATUS_TONE[beneficiary.accountStatus]}>{ACCOUNT_STATUS_LABEL[beneficiary.accountStatus]}</Badge>}
    <details className="relative"><summary className="cursor-pointer rounded p-2" aria-label={`Thao tác với ${beneficiary.nickname}`}>•••</summary>
      <div className="absolute right-0 z-10 rounded-lg border bg-white p-2 shadow"><Button variant="ghost" onClick={() => setRenaming(true)}>Đổi tên</Button>
        <Button variant="ghost" onClick={() => { remove.reset(); setDeleting(true); }}>Xóa</Button></div></details></div>
    {renaming && <RenameBeneficiaryDialog beneficiary={beneficiary} onClose={() => setRenaming(false)} />}
    <ConfirmDialog open={deleting} title={`Xóa ${beneficiary.nickname} khỏi danh bạ?`} confirmLabel="Xóa" tone="danger"
      onClose={() => setDeleting(false)} onConfirm={() => remove.mutateAsync()}
      body={<><p>Bạn có thể thêm lại người nhận sau.</p>{remove.isError && <Alert tone="error">{describeError(remove.error)}</Alert>}</>} /></>;
}
