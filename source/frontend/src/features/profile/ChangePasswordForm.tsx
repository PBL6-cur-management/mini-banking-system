import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ApiRequestError } from '../../api/client';
import { ERROR_CODE } from '../../api/error-codes';
import { identityApi } from '../../api/identity/endpoints';
import { session } from '../../auth/session';
import { describeError } from '../../shared/errors/error-messages';
import { useToast } from '../../shared/toast/useToast';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { PasswordField } from '../../shared/ui/PasswordField';
import { changePasswordSchema, type ChangePasswordForm as ChangePasswordValues } from './profile.schemas';

const ERROR_OVERRIDES = {
  [ERROR_CODE.RATE_LIMITED]: 'Bạn đã nhập sai quá 5 lần. Chức năng đổi mật khẩu bị khóa 15 phút.',
};

export function ChangePasswordForm() {
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordValues>({ resolver: zodResolver(changePasswordSchema) });

  const change = useMutation({
    mutationFn: identityApi.changePassword,
    onSuccess: (pair) => {
      // The old refresh token was revoked server-side; keeping it would end the session at the next refresh.
      session.setPair(pair);
      reset();
      toast.success('Đổi mật khẩu thành công. Các thiết bị khác sẽ bị đăng xuất.');
    },
  });

  const inlineError =
    change.error instanceof ApiRequestError && change.error.code === ERROR_CODE.INVALID_PASSWORD
      ? describeError(change.error)
      : undefined;

  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold text-ink">Đổi mật khẩu</h2>
      <form onSubmit={handleSubmit((v) => change.mutate(v))} className="space-y-4" noValidate>
        {change.error && !inlineError && <Alert tone="error">{describeError(change.error, ERROR_OVERRIDES)}</Alert>}
        <PasswordField
          label="Mật khẩu hiện tại"
          autoComplete="current-password"
          error={errors.currentPassword?.message ?? inlineError}
          {...register('currentPassword')}
        />
        <PasswordField
          label="Mật khẩu mới"
          autoComplete="new-password"
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <Button type="submit" loading={change.isPending}>
          Đổi mật khẩu
        </Button>
      </form>
    </Card>
  );
}
