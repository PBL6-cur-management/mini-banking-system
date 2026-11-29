import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '../api/identity/types';
import { PATHS } from '../app/paths';
import { FullPageSpinner } from '../shared/ui/Spinner';
import { landingPathFor } from './landing';
import { session } from './session';
import { useSession } from './useSession';

export function RequireRole({ role }: { role: Role }) {
  const { status, user } = useSession();
  const location = useLocation();
  useEffect(() => {
    if (status === 'restoring') void session.refreshOnce();
  }, [status]);
  if (status === 'restoring') return <FullPageSpinner />;
  if (!user) return <Navigate to={PATHS.login} replace state={{ from: location.pathname }} />;
  if (user.role !== role) return <Navigate to={landingPathFor(user.role)} replace />;
  return <Outlet />;
}
