import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { submitOperation } from '../operation-recovery/operation-service';
import { TXN_MAX_AMOUNT, TXN_MIN_AMOUNT } from '../../api/transaction/limits';
import { PATHS } from '../../app/paths';
import { describeError } from '../../shared/errors/error-messages';
import { formatVnd } from '../../shared/format/money';
import { newIdempotencyKey } from '../../shared/idempotency';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { ACCOUNTS_QUERY_KEY } from '../accounts/account-queries';
import { DASHBOARD_QUERY_KEY } from '../dashboard/DashboardPage';
import { TRANSACTIONS_QUERY_KEY, transactionQueryKey } from '../transactions/transaction-queries';
import type { TransferDraft } from './TransferForm';

const TRANSFER_ERROR_OVERRIDES = {
  LIMIT_EXCEEDED: `Số tiền phải từ ${formatVnd(TXN_MIN_AMOUNT)} đến ${formatVnd(TXN_MAX_AMOUNT)}.`,
};

export function ConfirmTransferDialog({ draft, onBack }: { draft: TransferDraft; onBack: () => void }) {
  // The confirmed command and key are persisted before the first network attempt.
  const [key] = useState(newIdempotencyKey);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: () => submitOperation({ kind: 'TRANSFER', sourceNumber: draft.source.accountNumber, body: { ...draft.values, description: draft.values.description || undefined } }, key),
    onSuccess: (result) => {
      const { data, replayed } = result;
      const requestId = (result as { requestId?: string | null }).requestId ?? data.requestId;
      void qc.invalidateQueries({ queryKey: ['daily-transfer-limit'] });
      qc.setQueryData(transactionQueryKey(data.id), data);
      void qc.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY });
      void qc.invalidateQueries({ queryKey: TRANSACTIONS_QUERY_KEY, exact: true });
      navigate(PATHS.transactionResult(data.id), { replace: true, state: { replayed, requestId } });
    },
  });
  const { values, source, recipient } = draft;
  return (
    <Modal open title="Xác nhận chuyển tiền" onClose={mutation.isPending ? () => undefined : onBack}>
      <dl className="space-y-3 text-sm">
        <Row label="Từ tài khoản" value={`${source.accountNumber} · khả dụng ${formatVnd(source.availableBalance)}`} />
        <Row label="Đến" value={`${recipient.maskedName} · ${recipient.accountNumber}`} />
        <div><dt className="text-gray-500">Số tiền</dt><dd className="text-2xl font-semibold">{formatVnd(values.amount)}</dd></div>
        {values.description && <Row label="Nội dung" value={values.description} />}
      </dl>
      {mutation.isError && <div className="mt-3"><Alert tone="error">{describeError(mutation.error, TRANSFER_ERROR_OVERRIDES)}</Alert></div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onBack} disabled={mutation.isPending}>Quay lại</Button>
        <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
          {mutation.isError ? 'Thử lại' : 'Xác nhận'}
        </Button>
      </div>
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-gray-500">{label}</dt><dd className="break-words">{value}</dd></div>;
}
