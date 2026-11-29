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
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { TextField } from '../../shared/ui/TextField';
import { TRANSFER_PREFILL_PARAM } from '../transfer/transfer-schema';
import { BENEFICIARIES_QUERY_KEY, NICKNAME_MAX_LENGTH } from './beneficiary-queries';

export function BeneficiaryRow({ beneficiary: b }: { beneficiary: BeneficiaryDto }) {
  const [renaming, setRenaming] = useState(false);
  const [nickname, setNickname] = useState(b.nickname);
  const [deleting, setDeleting] = useState(false);
  const client = useQueryClient();
  const toast = useToast();
  const remove = useMutation({ mutationFn: () => beneficiaryApi.remove(b.id), onSuccess: async () => { await client.invalidateQueries({ queryKey: BENEFICIARIES_QUERY_KEY }); toast.success('Đã xóa người nhận'); } });
  const rename = useMutation({ mutationFn: () => beneficiaryApi.rename(b.id, nickname.trim()), onSuccess: async () => { await client.invalidateQueries({ queryKey: BENEFICIARIES_QUERY_KEY }); setRenaming(false); toast.success('Đã đổi tên người nhận'); } });
  return <><div className="border-b border-gray-200 py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="font-semibold">{b.nickname}</p><p className="break-words text-sm text-gray-500">{b.maskedName} · <span className="tabular-nums">{b.accountNumber}</span></p></div>
    <div className="flex flex-wrap items-center gap-2">{b.accountStatus === 'ACTIVE' ? <Link className="action-link text-sm" to={`${PATHS.transfer}?${TRANSFER_PREFILL_PARAM}=${b.accountNumber}`}>Chuyển tiền</Link> : <Badge tone={ACCOUNT_STATUS_TONE[b.accountStatus]}>{ACCOUNT_STATUS_LABEL[b.accountStatus]}</Badge>}<Button variant="ghost" onClick={() => { setNickname(b.nickname); setRenaming(!renaming); rename.reset(); }}>Đổi tên</Button><Button variant="ghost" onClick={() => { remove.reset(); setDeleting(true); }}>Xóa</Button></div></div>
    {renaming && <form className="mt-4 max-w-md space-y-3 border-t border-gray-200 pt-4" onSubmit={(e) => { e.preventDefault(); if (nickname.trim()) rename.mutate(); }}><TextField autoFocus label="Tên gợi nhớ" required maxLength={NICKNAME_MAX_LENGTH} value={nickname} onChange={(e) => setNickname(e.target.value)} />{rename.isError && <Alert tone="error">{describeError(rename.error)}</Alert>}<div className="flex gap-2"><Button type="submit" loading={rename.isPending} disabled={!nickname.trim()}>Lưu tên</Button><Button variant="secondary" type="button" disabled={rename.isPending} onClick={() => setRenaming(false)}>Hủy</Button></div></form>}
  </div><ConfirmDialog open={deleting} title={`Xóa ${b.nickname} khỏi danh bạ?`} confirmLabel="Xóa" tone="danger" onClose={() => setDeleting(false)} onConfirm={() => remove.mutateAsync()} body={<><p>Bạn có thể thêm lại người nhận sau.</p>{remove.isError && <Alert tone="error">{describeError(remove.error)}</Alert>}</>} /></>;
}
