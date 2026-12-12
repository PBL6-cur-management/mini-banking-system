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
    <div className="auth-form">
      <div className="auth-form-heading">
        <p className="auth-form-kicker">Tài khoản mới</p>
        <h1>Đăng ký</h1>
        <p>Tạo hồ sơ khách hàng để trải nghiệm các chức năng của MiniBank.</p>
      </div>

      <form onSubmit={handleSubmit((v) => signUp.mutate(v))} className="auth-form-fields" noValidate>
        {showAlert && (
          <Alert
            tone="error"
            requestId={signUp.error instanceof ApiRequestError ? signUp.error.body.requestId : null}
          >
            {describeError(signUp.error)}
          </Alert>
        )}
        <TextField
          label="Họ và tên"
          autoComplete="name"
          placeholder="Nguyễn Văn An"
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="vidu@email.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Số điện thoại"
          type="tel"
          autoComplete="tel"
          inputMode="numeric"
          placeholder="0912 345 678"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <PasswordField
          label="Mật khẩu"
          autoComplete="new-password"
          placeholder="Tối thiểu 8 ký tự"
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          label="Nhập lại mật khẩu"
          autoComplete="new-password"
          placeholder="Nhập lại mật khẩu"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" className="auth-submit" loading={signUp.isPending}>
          Đăng ký
        </Button>
      </form>

      <p className="auth-switch">
        Đã có tài khoản?{' '}
        <Link to={PATHS.login}>
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
