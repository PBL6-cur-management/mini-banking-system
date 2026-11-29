import { useQuery } from '@tanstack/react-query';
import { accountApi } from '../../api/account/endpoints';
import { useDebouncedValue } from '../../shared/hooks/useDebouncedValue';
import { ACCOUNT_NUMBER_LENGTH, LOOKUP_DEBOUNCE_MS } from './beneficiary-queries';

export function useAccountLookup(rawNumber: string) {
  const sanitized = rawNumber.replace(/\D/g, '');
  const number = useDebouncedValue(sanitized, LOOKUP_DEBOUNCE_MS);
  return useQuery({ queryKey: ['account-lookup', number], queryFn: () => accountApi.lookup(number),
    enabled: number.length === ACCOUNT_NUMBER_LENGTH && number === sanitized, retry: false });
}
