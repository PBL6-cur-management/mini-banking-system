import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { ApiRequestError } from '../../api/client';
import { ERROR_CODE } from '../../api/error-codes';
import { identityApi } from '../../api/identity/endpoints';
import { PATHS } from '../../app/paths';
import { landingPathFor } from '../../auth/landing';
import { session } from '../../auth/session';
import { describeError } from '../../shared/errors/error-messages';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { PasswordField } from '../../shared/ui/PasswordField';
import { TextField } from '../../shared/ui/TextField';
import { registerSchema, type RegisterForm } from './auth.schemas';

const EMAIL_TAKEN_MESSAGE = 'Email đã được đăng ký';

export function RegisterPage() {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) });

  const signUp = useMutation({
    mutationFn: async (v: RegisterForm) => {
      const credentials = { email: v.email, password: v.password };
      await identityApi.register({ ...credentials, fullName: v.fullName, phone: v.phone });
      return identityApi.login(credentials);
    },
    onSuccess: (pair) => {
      session.setPair(pair);
      navigate(landingPathFor(pair.user.role), { replace: true });
    },
    onError: (error) => {
      if (error instanceof ApiRequestError && error.code === ERROR_CODE.ALREADY_EXISTS) {
        setError('email', { message: EMAIL_TAKEN_MESSAGE });
      }
    },
  });

  const showAlert = signUp.error && !(signUp.error instanceof ApiRequestError && signUp.error.code === ERROR_CODE.ALREADY_EXISTS);

  return (
    <Card className="p-8">
      <h1 className="text-2xl font-semibold text-ink">Đăng ký</h1>
      <p className="mb-6 text-sm text-gray-500">Mở tài khoản MiniBank trong vài phút</p>

      <form onSubmit={handleSubmit((v) => signUp.mutate(v))} className="space-y-4" noValidate>
        {showAlert && (
          <Alert
            tone="error"
            requestId={signUp.error instanceof ApiRequestError ? signUp.error.body.requestId : null}
          >
            {describeError(signUp.error)}
          </Alert>
        )}
        <TextField label="Họ và tên" autoComplete="name" error={errors.fullName?.message} {...register('fullName')} />
        <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
        <TextField
          label="Số điện thoại"
          type="tel"
          autoComplete="tel"
          inputMode="numeric"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <PasswordField
          label="Mật khẩu"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          label="Nhập lại mật khẩu"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" className="w-full" loading={signUp.isPending}>
          Đăng ký
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-gray-600">
        Đã có tài khoản?{' '}
        <Link to={PATHS.login} className="font-medium text-brand-600 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </Card>
  );
}
