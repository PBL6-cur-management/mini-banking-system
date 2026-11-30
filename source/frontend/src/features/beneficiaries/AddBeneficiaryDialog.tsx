import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiRequestError } from '../../api/client';
import { beneficiaryApi } from '../../api/account/endpoints';
import type { BeneficiaryDto } from '../../api/account/types';
import { describeError } from '../../shared/errors/error-messages';
import { ACCOUNT_STATUS_LABEL, ACCOUNT_STATUS_TONE } from '../../shared/labels/account-labels';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Avatar } from '../../shared/ui/Avatar';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { Modal } from '../../shared/ui/Modal';
import { TextField } from '../../shared/ui/TextField';
import { ACCOUNT_NUMBER_LENGTH, BENEFICIARIES_QUERY_KEY, NICKNAME_MAX_LENGTH } from './beneficiary-queries';
import { useAccountLookup } from './useAccountLookup';

interface Props { open: boolean; onClose: () => void; initialAccountNumber?: string; onSaved?: (beneficiary: BeneficiaryDto) => void; inline?: boolean }
const DUPLICATE_CODE = 'ALREADY_EXISTS';

export function AddBeneficiaryDialog({ open, onClose, initialAccountNumber = '', onSaved, inline }: Props) {
  const [number, setNumber] = useState(initialAccountNumber);
  const [nickname, setNickname] = useState('');
  const [nicknameEdited, setNicknameEdited] = useState(false);
  const client = useQueryClient();
  const toast = useToast();
  const lookup = useAccountLookup(open ? number : '');
  const matches = lookup.isSuccess && lookup.data.accountNumber === number && number.length === ACCOUNT_NUMBER_LENGTH;
  const displayedNickname = nicknameEdited ? nickname : matches ? lookup.data.maskedName : '';
  const save = useMutation({ mutationFn: () => beneficiaryApi.create(number, displayedNickname.trim()), onSuccess: async (beneficiary) => {
    await client.invalidateQueries({ queryKey: BENEFICIARIES_QUERY_KEY }); toast.success('Đã lưu người nhận'); onSaved?.(beneficiary); onClose();
  }, onError: (error) => {
    if (error instanceof ApiRequestError && error.code === DUPLICATE_CODE) {
      void client.invalidateQueries({ queryKey: BENEFICIARIES_QUERY_KEY });
    }
  } });
  useEffect(() => { if (open) { setNumber(initialAccountNumber); setNickname(''); setNicknameEdited(false); } }, [open, initialAccountNumber]);
  const duplicate = save.error instanceof ApiRequestError && save.error.code === DUPLICATE_CODE;
  const content = <>
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); if (matches && displayedNickname.trim()) save.mutate(); }}>
      <TextField label="Số tài khoản" inputMode="numeric" maxLength={ACCOUNT_NUMBER_LENGTH} value={number}
        onChange={(event) => { setNumber(event.target.value.replace(/\D/g, '')); save.reset(); }}
        error={duplicate ? describeError(save.error) : lookup.isError && number.length === ACCOUNT_NUMBER_LENGTH ? describeError(lookup.error) : undefined} />
      {matches && <Card className="flex items-center gap-3"><Avatar name={lookup.data.maskedName} /><div><p className="font-medium">{lookup.data.maskedName}</p>
        {lookup.data.status !== 'ACTIVE' && <Badge tone={ACCOUNT_STATUS_TONE[lookup.data.status]}>{ACCOUNT_STATUS_LABEL[lookup.data.status]}</Badge>}</div></Card>}
      <TextField label="Tên gợi nhớ" value={displayedNickname} maxLength={NICKNAME_MAX_LENGTH} required
        onChange={(event) => { setNickname(event.target.value); setNicknameEdited(true); }} />
      {save.isError && !duplicate && <Alert tone="error">{describeError(save.error)}</Alert>}
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" disabled={save.isPending} onClick={onClose}>Hủy</Button>
        <Button type="submit" disabled={!matches || !displayedNickname.trim()} loading={save.isPending}>Lưu người nhận</Button></div>
    </form>
  </>;
  return inline ? <section aria-label="Thêm người nhận" className="form-sheet mb-6 max-w-xl"><h2 className="mb-4 text-lg font-semibold">Thêm người nhận</h2>{content}</section> : <Modal open={open} title="Thêm người nhận" onClose={save.isPending ? () => undefined : onClose}>{content}</Modal>;
}
