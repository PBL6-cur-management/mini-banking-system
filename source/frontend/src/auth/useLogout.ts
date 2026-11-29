import { useNavigate } from 'react-router';
import { identityApi } from '../api/identity/endpoints';
import { PATHS } from '../app/paths';
import { queryClient } from '../app/query-client';
import { session } from './session';

export function useLogout() {
  const navigate = useNavigate();
  return async () => {
    const token = session.getRefreshToken();
    if (token) await identityApi.logout(token).catch(() => undefined); // logout always succeeds locally
    session.clear();
    queryClient.clear();
    navigate(PATHS.login, { replace: true });
  };
}
