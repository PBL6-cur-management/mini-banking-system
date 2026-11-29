import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { landingPathFor } from '../../auth/landing';
import { session } from '../../auth/session';
import { useSession } from '../../auth/useSession';
import { FullPageSpinner } from '../../shared/ui/Spinner';

export function AuthLayout() {
  const { status, user } = useSession();
  const location = useLocation();
  useEffect(() => {
    if (status === 'restoring') void session.refreshOnce();
  }, [status]);

  if (status === 'restoring') return <FullPageSpinner />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? landingPathFor(user.role)} replace />;
  }

  return (
    <div className="flex min-h-screen bg-surface">
      <div className="hidden flex-1 flex-col justify-between bg-gradient-to-br from-brand-600 to-brand-700 p-12 text-white md:flex">
        <p className="text-2xl font-bold">MiniBank</p>
        <div>
          <h2 className="text-3xl font-semibold leading-snug">Ngân hàng số đơn giản, an toàn, mọi lúc mọi nơi.</h2>
          <p className="mt-3 max-w-md text-white/80">Chuyển khoản, theo dõi số dư và quản lý tài khoản trong một ứng dụng.</p>
        </div>
        <p className="text-sm text-white/60">Dự án học tập — không phải ngân hàng thật.</p>
      </div>
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
