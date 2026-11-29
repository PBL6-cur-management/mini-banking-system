import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { accountApi } from '../../api/account/endpoints';
import { PATHS } from '../../app/paths';
import { useToast } from '../../shared/toast/useToast';
import { DASHBOARD_QUERY_KEY } from '../dashboard/DashboardPage';
import { ACCOUNTS_QUERY_KEY } from './account-queries';

export function useOpenAccount() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  return useMutation({ mutationFn: accountApi.open, onSuccess: async (account) => {
    await Promise.all([client.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY }), client.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY })]);
    toast.success(`Đã mở tài khoản ${account.accountNumber}`);
    navigate(PATHS.account(account.id));
  } });
}
