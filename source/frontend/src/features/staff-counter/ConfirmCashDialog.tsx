import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { submitOperation } from '../operation-recovery/operation-service';
import type { AccountDto, CashOperationDto, CashOperationRequest, CashOperationType } from '../../api/account/types';
import { ApiRequestError, NetworkError } from '../../api/client';
import { describeError } from '../../shared/errors/error-messages';
import { formatVnd } from '../../shared/format/money';
import { newIdempotencyKey } from '../../shared/idempotency';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { ACCOUNTS_QUERY_KEY, accountQueryKey } from '../accounts/account-queries';

interface Props { type: CashOperationType; request: CashOperationRequest; account: AccountDto;
  onDone: (result: { op: CashOperationDto; replayed: boolean }) => void; onCancel: () => void }
const SERVER_ERROR_STATUS = 500;
const TIMEOUT_STATUS = 408;
const RATE_LIMIT_STATUS = 429;
const CONCURRENT_RETRY_CODE = 'INTERNAL_ERROR';

export function ConfirmCashDialog({ type, request, account, onDone, onCancel }: Props) {
  const [key] = useState(newIdempotencyKey);
  const client = useQueryClient();
  const send = useMutation({ retry: false,
    mutationFn: () => submitOperation({ kind: type, body: request }, key),
    onSuccess: async ({ data, replayed }) => {
      await Promise.all([client.invalidateQueries({ queryKey: accountQueryKey(account.id) }), client.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY })]);
      onDone({ op: data, replayed });
    },
  });
  const retryable = send.error instanceof NetworkError || send.error instanceof ApiRequestError &&
    (send.error.status >= SERVER_ERROR_STATUS || send.error.status === TIMEOUT_STATUS || send.error.status === RATE_LIMIT_STATUS || send.error.code === CONCURRENT_RETRY_CODE);
  return <Modal open title={type === 'DEPOSIT' ? 'Xác nhận nộp tiền' : 'Xác nhận rút tiền'} onClose={send.isPending ? () => undefined : onCancel}>
    <div className="space-y-3"><p>{account.ownerName} · {account.accountNumber}</p><p className="text-2xl font-semibold">{formatVnd(request.amount)}</p>
      {request.note && <p>{request.note}</p>}
      {send.error instanceof NetworkError ? <Alert tone="error">Mất kết nối. Bấm Thử lại — giao dịch sẽ không bị ghi hai lần.</Alert>
        : send.isError && <Alert tone="error">{describeError(send.error)}</Alert>}
      <Alert tone="warning">Nếu mất kết nối, yêu cầu đã xác nhận vẫn được lưu trong tab này. Đóng hộp thoại để tiếp tục yêu cầu cũ ở phần kiểm tra kết quả; không tạo lại giao dịch.</Alert>
      <div className="flex justify-end gap-2"><Button variant="secondary" disabled={send.isPending} onClick={onCancel}>Hủy</Button>
        <Button loading={send.isPending} disabled={send.isError && !retryable} onClick={() => send.mutate()}>{send.isError ? 'Thử lại' : 'Xác nhận'}</Button></div>
    </div></Modal>;
}
