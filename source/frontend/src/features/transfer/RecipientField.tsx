import type { UseQueryResult } from '@tanstack/react-query';
import type { AccountLookupDto } from '../../api/account/types';
import { describeError } from '../../shared/errors/error-messages';
import { Avatar } from '../../shared/ui/Avatar';
import { Card } from '../../shared/ui/Card';
import { Spinner } from '../../shared/ui/Spinner';
import { TextField } from '../../shared/ui/TextField';
import { ACCOUNT_NUMBER_LENGTH } from '../beneficiaries/beneficiary-queries';

export function RecipientField({ value, onChange, error, lookup }: {
  value: string; onChange: (value: string) => void; error?: string; lookup: UseQueryResult<AccountLookupDto>;
}) {
  const complete = value.length === ACCOUNT_NUMBER_LENGTH;
  return (
    <div className="space-y-2">
      <TextField label="Số tài khoản nhận" inputMode="numeric" maxLength={ACCOUNT_NUMBER_LENGTH} value={value}
        error={error ?? (complete && lookup.isError ? describeError(lookup.error) : undefined)}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))} />
      {complete && lookup.isFetching && <Spinner size="sm" />}
      {complete && lookup.isSuccess && lookup.data.accountNumber === value && (
        <Card className="flex items-center gap-3 p-3"><Avatar name={lookup.data.maskedName} />
          <p className="font-medium">{lookup.data.maskedName}</p></Card>
      )}
    </div>
  );
}
