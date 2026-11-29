import { useState, type ComponentProps } from 'react';
import { describeError } from '../../shared/errors/error-messages';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog';
import { useOpenAccount } from './useOpenAccount';

export function OpenAccountButton({ variant = 'primary' }: { variant?: ComponentProps<typeof Button>['variant'] }) {
  const [open, setOpen] = useState(false);
  const mutation = useOpenAccount();
  return <><Button variant={variant} onClick={() => { mutation.reset(); setOpen(true); }}>Mở tài khoản</Button>
    <ConfirmDialog open={open} title="Mở tài khoản" confirmLabel="Xác nhận mở tài khoản" onClose={() => setOpen(false)}
      onConfirm={() => mutation.mutateAsync()} body={<div className="space-y-3">
        <p>Mở thêm một tài khoản thanh toán VND. Mỗi khách hàng có tối đa 3 tài khoản đang hoạt động.</p>
        {mutation.isError && <Alert tone="error">{describeError(mutation.error)}</Alert>}
      </div>} /></>;
}
