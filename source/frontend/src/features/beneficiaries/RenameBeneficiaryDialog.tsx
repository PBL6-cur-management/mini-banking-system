import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { beneficiaryApi } from '../../api/account/endpoints';
import type { BeneficiaryDto } from '../../api/account/types';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { TextField } from '../../shared/ui/TextField';
import { BENEFICIARIES_QUERY_KEY, NICKNAME_MAX_LENGTH } from './beneficiary-queries';

export function RenameBeneficiaryDialog({ beneficiary, onClose }: { beneficiary: BeneficiaryDto; onClose: () => void }) {
  const [nickname, setNickname] = useState(beneficiary.nickname);
  const client = useQueryClient();
  const toast = useToast();
  const rename = useMutation({ mutationFn: () => beneficiaryApi.rename(beneficiary.id, nickname.trim()), onSuccess: async () => {
    await client.invalidateQueries({ queryKey: BENEFICIARIES_QUERY_KEY }); toast.success('Đã đổi tên người nhận'); onClose();
  } });
  return <Modal open title="Đổi tên người nhận" onClose={rename.isPending ? () => undefined : onClose}>
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (nickname.trim()) rename.mutate(); }}>
      <TextField label="Tên gợi nhớ" autoFocus required maxLength={NICKNAME_MAX_LENGTH} value={nickname} onChange={(event) => setNickname(event.target.value)} />
      {rename.isError && <Alert tone="error">{describeError(rename.error)}</Alert>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" disabled={rename.isPending} onClick={onClose}>Hủy</Button>
        <Button type="submit" disabled={!nickname.trim()} loading={rename.isPending}>Lưu</Button></div>
    </form></Modal>;
}
