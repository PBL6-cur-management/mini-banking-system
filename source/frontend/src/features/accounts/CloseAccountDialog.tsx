import { useMutation, useQueryClient } from '@tanstack/react-query';
import { accountApi } from '../../api/account/endpoints';
import type { AccountDetailDto } from '../../api/account/types';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { DASHBOARD_QUERY_KEY } from '../dashboard/DashboardPage';
import { ACCOUNTS_QUERY_KEY, accountQueryKey } from './account-queries';

export function CloseAccountDialog({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const client = useQueryClient();
  const account = client.getQueryData<AccountDetailDto>(accountQueryKey(accountId));
  const toast = useToast();
  const empty = account?.status === 'ACTIVE' && account.balance === 0 && account.availableBalance === 0;
  const close = useMutation({ mutationFn: () => accountApi.close(accountId), onSuccess: async () => {
    await Promise.all([client.invalidateQueries({ queryKey: accountQueryKey(accountId) }),
      client.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY }), client.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })]);
    toast.success('Đã đóng tài khoản'); onClose();
  } });
  return <Modal open title="Đóng tài khoản?" onClose={close.isPending ? () => undefined : onClose}>
    {empty ? <p>Tài khoản <b>{account.accountNumber}</b> sẽ bị đóng vĩnh viễn. Lịch sử giao dịch vẫn được giữ lại.</p>
      : <Alert tone="warning">Số dư phải bằng 0 và không còn khoản chờ xử lý. Hãy chuyển hết số dư trước khi đóng.</Alert>}
    {close.isError && <Alert tone="error">{describeError(close.error)}</Alert>}
    <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" disabled={close.isPending} onClick={onClose}>Hủy</Button>
      <Button variant="danger" disabled={!empty} loading={close.isPending} onClick={() => close.mutate()}>Đóng tài khoản</Button></div>
  </Modal>;
}
