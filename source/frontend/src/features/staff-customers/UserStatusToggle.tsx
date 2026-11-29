import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { identityApi } from '../../api/identity/endpoints';
import type { UserDto, UserStatus } from '../../api/identity/types';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Button } from '../../shared/ui/Button';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';

export function UserStatusToggle({ user }: { user: UserDto }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const change = useMutation({
    mutationFn: (status: UserStatus) => identityApi.setUserStatus(user.id, status),
    onSuccess: (updated) => {
      queryClient.setQueryData(['user', user.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success(updated.status === 'DISABLED' ? 'Đã vô hiệu hóa khách hàng.' : 'Đã kích hoạt lại khách hàng.');
    },
    onError: (error) => toast.error(describeError(error)),
  });

  if (user.status === 'DISABLED') {
    return (
      <Button loading={change.isPending} onClick={() => change.mutate('ACTIVE')}>
        Kích hoạt lại
      </Button>
    );
  }

  return (
    <>
      <Button variant="danger" onClick={() => setConfirmOpen(true)}>
        Vô hiệu hóa
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        title="Vô hiệu hóa khách hàng?"
        body="Khách hàng sẽ không đăng nhập được. Phiên hiện tại hết hiệu lực trong tối đa 15 phút."
        confirmLabel="Vô hiệu hóa"
        tone="danger"
        onConfirm={() => change.mutateAsync('DISABLED')}
        onClose={() => setConfirmOpen(false)}
      />
    </>
  );
}
