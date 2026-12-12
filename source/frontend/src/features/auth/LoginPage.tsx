import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router';
import { ERROR_CODE } from '../../api/error-codes';
import { identityApi } from '../../api/identity/endpoints';
import { ApiRequestError } from '../../api/client';
import { PATHS } from '../../app/paths';
import { landingPathFor } from '../../auth/landing';
import { session } from '../../auth/session';
import { describeError } from '../../shared/errors/error-messages';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { PasswordField } from '../../shared/ui/PasswordField';
import { TextField } from '../../shared/ui/TextField';
import { loginSchema, type LoginForm } from './auth.schemas';
import { DemoAccounts } from './DemoAccounts';

const ERROR_OVERRIDES = {
  [ERROR_CODE.RATE_LIMITED]: 'Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 1 phút.',
};

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const login = useMutation({
    mutationFn: identityApi.login,
    onSuccess: (pair) => {
      session.setPair(pair);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from ?? landingPathFor(pair.user.role), { replace: true });
    },
  });

  return (
    <div className="auth-form">
      <div className="auth-form-heading">
        <p className="auth-form-kicker">MiniBank</p>
        <h1>Đăng nhập</h1>
        <p>Chào mừng bạn quay lại. Tiếp tục quản lý tài khoản mô phỏng.</p>
      </div>

      <form onSubmit={handleSubmit((v) => login.mutate(v))} className="auth-form-fields" noValidate>
        {login.error && (
          <Alert
            tone="error"
            requestId={login.error instanceof ApiRequestError ? login.error.body.requestId : null}
          >
            {describeError(login.error, ERROR_OVERRIDES)}
          </Alert>
        )}
        <TextField
          label="Email"
          type="email"
          autoComplete="username"
          placeholder="vidu@email.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordField
          label="Mật khẩu"
          autoComplete="current-password"
          placeholder="Nhập mật khẩu"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" className="auth-submit" loading={login.isPending}>
          Đăng nhập
        </Button>
      </form>

      <p className="auth-switch">
        Chưa có tài khoản?{' '}
        <Link to={PATHS.register}>
          Đăng ký
        </Link>
      </p>

      <DemoAccounts
        onPick={(email, password) => {
          setValue('email', email, { shouldValidate: true });
          setValue('password', password, { shouldValidate: true });
        }}
      />
    </div>
  );
}
