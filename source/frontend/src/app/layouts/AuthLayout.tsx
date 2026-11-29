import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, Link } from 'react-router';
import { landingPathFor } from '../../auth/landing';
import { session } from '../../auth/session';
import { useSession } from '../../auth/useSession';
import { FullPageSpinner } from '../../shared/ui/Spinner';
import { PATHS } from '../paths';

export function AuthLayout() {
  const { status, user } = useSession();
  const location = useLocation();
  useEffect(() => { if (status === 'restoring') void session.refreshOnce(); }, [status]);
  if (status === 'restoring') return <FullPageSpinner />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? landingPathFor(user.role)} replace />;
  }
  return <div className="flex min-h-screen flex-col bg-white"><header className="flex min-h-20 items-center justify-between gap-4 border-b border-gray-100 px-6 sm:px-12"><Link to={PATHS.login} className="text-[25px] font-bold tracking-tight text-ink">Mini<span className="text-brand-600">Bank</span></Link><span className="text-xs text-gray-500">Ngân hàng mô phỏng</span></header><main className="flex flex-1 justify-center px-6 py-10 sm:py-14"><div className="w-full max-w-[400px]"><Outlet /></div></main><footer className="px-6 py-5 text-center text-xs text-gray-500">Môi trường phục vụ học tập. Không phải ngân hàng thật.</footer></div>;
}
