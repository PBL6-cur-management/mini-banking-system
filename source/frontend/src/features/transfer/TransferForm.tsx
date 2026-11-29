import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { accountApi } from '../../api/account/endpoints';
import type { AccountDto, AccountLookupDto } from '../../api/account/types';
import { TXN_DESCRIPTION_MAX_LENGTH } from '../../api/transaction/limits';
import { ACCOUNT_STATUS_LABEL } from '../../shared/labels/account-labels';
import { Button } from '../../shared/ui/Button';
import { Card } from '../../shared/ui/Card';
import { ErrorState } from '../../shared/ui/ErrorState';
import { MoneyInput } from '../../shared/ui/MoneyInput';
import { Spinner } from '../../shared/ui/Spinner';
import { TextField } from '../../shared/ui/TextField';
import { ACCOUNTS_QUERY_KEY } from '../accounts/account-queries';
import { useAccountLookup } from '../beneficiaries/useAccountLookup';
import { BeneficiaryPicker } from './BeneficiaryPicker';
import { RecipientField } from './RecipientField';
import { SourceAccountSelect } from './SourceAccountSelect';
import { transferSchema, type TransferValues } from './transfer-schema';

export interface TransferDraft { values: TransferValues; source: AccountDto; recipient: AccountLookupDto }

export function TransferForm({ initialRecipient, onReview }: { initialRecipient: string; onReview: (draft: TransferDraft) => void }) {
  const accounts = useQuery({ queryKey: ACCOUNTS_QUERY_KEY, queryFn: accountApi.list });
  const active = accounts.data?.filter((a) => a.status === 'ACTIVE') ?? [];
  const form = useForm<TransferValues>({
    resolver: zodResolver(transferSchema),
    defaultValues: { fromAccountId: '', toAccountNumber: initialRecipient, amount: 0, description: '' },
  });
  const sourceId = form.watch('fromAccountId');
  const toNumber = form.watch('toAccountNumber');
  const amount = form.watch('amount');
  const source = active.find((a) => a.id === sourceId);
  const lookup = useAccountLookup(toNumber);
  const recipient = lookup.data?.accountNumber === toNumber ? lookup.data : undefined;

  useEffect(() => {
    if (!form.getValues('fromAccountId') && active[0]) form.setValue('fromAccountId', active[0].id);
  }, [accounts.data]);

  const blocker = transferBlocker(source, recipient, lookup.isError, amount);
  if (accounts.isPending) return <Spinner />;
  if (accounts.isError) return <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />;
  if (!active.length) return <Card>Bạn chưa có tài khoản đang hoạt động để chuyển tiền.</Card>;

  return (
    <Card className="form-sheet">
      <form className="space-y-4" noValidate onSubmit={form.handleSubmit((values) => {
        if (source && recipient) onReview({ values, source, recipient });
      })}>
        <Controller control={form.control} name="fromAccountId" render={({ field, fieldState }) => (
          <SourceAccountSelect accounts={active} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
        )} />
        <BeneficiaryPicker onPick={(n) => form.setValue('toAccountNumber', n, { shouldValidate: true })} />
        <Controller control={form.control} name="toAccountNumber" render={({ field, fieldState }) => (
          <RecipientField value={field.value} onChange={field.onChange} error={fieldState.error?.message} lookup={lookup} />
        )} />
        <Controller control={form.control} name="amount" render={({ field, fieldState }) => (
          <MoneyInput label="Số tiền" value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
        )} />
        <TextField label="Nội dung" maxLength={TXN_DESCRIPTION_MAX_LENGTH} error={form.formState.errors.description?.message}
          {...form.register('description')} />
        {blocker && <p role="alert" className="text-sm text-debit">{blocker}</p>}
        <div className="border-t border-gray-200 pt-4"><Button type="submit" disabled={!!blocker || !recipient}>Kiểm tra chuyển tiền</Button></div>
      </form>
    </Card>
  );
}

/** What the server would fail anyway, said before submit. */
function transferBlocker(source: AccountDto | undefined, recipient: AccountLookupDto | undefined,
  notFound: boolean, amount: number): string | null {
  if (!source) return null;
  if (notFound) return 'Không tìm thấy tài khoản nhận';
  if (recipient?.accountNumber === source.accountNumber) return 'Không thể chuyển đến chính tài khoản nguồn';
  if (recipient && recipient.status !== 'ACTIVE') return `Tài khoản nhận ${ACCOUNT_STATUS_LABEL[recipient.status].toLowerCase()}`;
  if (amount > source.availableBalance) return 'Số dư khả dụng không đủ';
  return null;
}
