import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, Link } from 'react-router';
import { landingPathFor } from '../../auth/landing';
import { session } from '../../auth/session';
import { useSession } from '../../auth/useSession';
import { FullPageSpinner } from '../../shared/ui/Spinner';
import { PATHS } from '../paths';
import { AuthBrandPanel } from '../../features/auth/AuthBrandPanel';

export function AuthLayout() {
  const { status, user } = useSession();
  const location = useLocation();
  useEffect(() => { if (status === 'restoring') void session.refreshOnce(); }, [status]);
  if (status === 'restoring') return <FullPageSpinner />;
  if (user) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? landingPathFor(user.role)} replace />;
  }
  return (
    <div className="auth-page">
      <header className="auth-header">
        <Link to={PATHS.login} className="auth-wordmark" aria-label="MiniBank - Trang đăng nhập">
          Mini<span>Bank</span>
        </Link>
        <span className="auth-context">Ngân hàng mô phỏng</span>
      </header>
      <main className="auth-main">
        <div className="auth-shell">
          <AuthBrandPanel />
          <section className="auth-form-card" aria-live="polite">
            <Outlet />
          </section>
        </div>
      </main>
      <footer className="auth-footer">
        Môi trường phục vụ học tập. Không phải ngân hàng thật.
      </footer>
    </div>
  );
}
