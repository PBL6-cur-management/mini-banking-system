import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { accountApi } from '../../api/account/endpoints';
import type { AccountDto } from '../../api/account/types';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { ACCOUNTS_QUERY_KEY, accountQueryKey } from '../accounts/account-queries';

export function AccountStatusToggle({ account }: { account: AccountDto }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const toast = useToast();
  const freezing = account.status === 'ACTIVE';
  const label = freezing ? 'Khóa tài khoản' : 'Mở khóa';
  const change = useMutation({ mutationFn: () => accountApi.setStatus(account.id, freezing ? 'FROZEN' : 'ACTIVE'), onSuccess: async () => {
    await Promise.all([client.invalidateQueries({ queryKey: accountQueryKey(account.id) }),
      client.invalidateQueries({ queryKey: ['counter-account', account.accountNumber] }), client.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })]);
    toast.success(freezing ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản');
  } });
  if (account.status === 'CLOSED') return null;
  return <><Button variant={freezing ? 'danger' : 'primary'} onClick={() => { change.reset(); setOpen(true); }}>{label}</Button>
    <ConfirmDialog open={open} title={`${label}?`} confirmLabel={label} tone={freezing ? 'danger' : 'primary'}
      onClose={() => setOpen(false)} onConfirm={() => change.mutateAsync()}
      body={<div className="space-y-3"><p>{freezing ? 'Tài khoản sẽ không nhận hoặc chuyển tiền mới. Khoản tạm giữ hiện có vẫn được xử lý.' : 'Tài khoản sẽ hoạt động trở lại.'}</p>
        {change.isError && <Alert tone="error">{describeError(change.error)}</Alert>}</div>} /></>;
}
