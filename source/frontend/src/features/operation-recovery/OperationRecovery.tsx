import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router';
import type { CashOperationDto } from '../../api/account/types';
import { PATHS } from '../../app/paths';
import { useSession } from '../../auth/useSession';
import { describeError } from '../../shared/errors/error-messages';
import { formatDateTime } from '../../shared/format/date';
import { formatVnd } from '../../shared/format/money';
import { useOnlineStatus } from '../../shared/network/useOnlineStatus';
import { Alert } from '../../shared/ui/Alert';
import { Button } from '../../shared/ui/Button';
import { CashReceipt } from '../staff-counter/CashReceipt';
import { operationIsSending, resumeOperation } from './operation-service';
import { operationRevision, readPendingOperation, subscribeOperations, type FinancialCommand } from './pending-operation';

const OPERATION_LABEL: Record<FinancialCommand['kind'], string> = {
  TRANSFER: 'Chuyển tiền', BILL_PAYMENT: 'Thanh toán hóa đơn', DEPOSIT: 'Nộp tiền', WITHDRAWAL: 'Rút tiền',
};

export function OperationRecovery() {
  const { user } = useSession();
  return user ? <RecoveryForUser key={user.id} userId={user.id} /> : null;
}

function RecoveryForUser({ userId }: { userId: string }) {
  useSyncExternalStore(subscribeOperations, operationRevision);
  const online = useOnlineStatus();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [receipt, setReceipt] = useState<{ op: CashOperationDto; replayed: boolean } | null>(null);
  let pending = null;
  let storageError: unknown;
  try { pending = readPendingOperation(userId); } catch (error) { storageError = error; }
  const recovery = useMutation({
    mutationFn: resumeOperation,
    onSuccess: ({ data, replayed }) => {
      // Recovery can be initiated on any page. Refresh all mounted financial views.
      for (const queryKey of [['accounts'], ['account'], ['dashboard'], ['transactions'], ['bills'], ['saved-bills'], ['reports']]) {
        void client.invalidateQueries({ queryKey });
      }
      if ('status' in data) navigate(PATHS.transactionResult(data.id), { state: { replayed } });
      else setReceipt({ op: data, replayed });
    },
  });
  const pendingKey = pending?.key;
  const resetRecovery = recovery.reset;
  useEffect(() => {
    if (pendingKey) {
      setReceipt(null);
      resetRecovery();
    }
  }, [pendingKey, resetRecovery]);
  if (storageError) return <div className="mb-6"><Alert tone="error">{describeError(storageError)}</Alert></div>;
  if (!pending && receipt) return <section className="mb-6" aria-label="Kết quả yêu cầu đã khôi phục">
    <CashReceipt {...receipt} onNew={() => setReceipt(null)} />
  </section>;
  if (!pending) return recovery.isError ? <div className="mb-6">
    <Alert tone="error">{describeError(recovery.error)}</Alert>
    <Button variant="ghost" onClick={() => recovery.reset()}>Đóng thông báo</Button>
  </div> : null;

  const { command } = pending;
  const account = 'sourceNumber' in command ? command.sourceNumber : command.body.accountNumber;
  const sending = operationIsSending(userId);
  return <section className="no-print mb-6 rounded-lg border border-warning/30 bg-amber-50 p-4" aria-label="Yêu cầu cần kiểm tra kết quả">
    <h2 className="font-semibold">{sending ? 'Đang gửi yêu cầu đã xác nhận' : 'Yêu cầu chưa rõ kết quả'}</h2>
    <p className="mt-2 text-sm">{OPERATION_LABEL[command.kind]} · {formatVnd(command.body.amount)} · Tài khoản {account}</p>
    {command.kind === 'TRANSFER' && <p className="mt-1 text-sm">Đến tài khoản {command.body.toAccountNumber}</p>}
    {command.kind === 'BILL_PAYMENT' && <p className="mt-1 break-words text-sm">{command.body.billerCode} · Hóa đơn {command.body.billCode}</p>}
    <p className="mt-2 text-xs text-gray-600">Đã xác nhận lúc {formatDateTime(pending.createdAt)}. Bản lưu thuộc tab này và vẫn còn khi tải lại trang.</p>
    <p className="mt-2 text-sm">Tiếp tục sẽ gửi đúng yêu cầu đã xác nhận với mã chống trùng cũ. Nếu chưa được ghi nhận, yêu cầu sẽ được thực hiện; nếu đã ghi nhận, hệ thống trả lại kết quả cũ.</p>
    <p className="mt-1 text-sm">Không tạo lại giao dịch ở tab khác khi chưa rõ kết quả.</p>
    {recovery.isError && <div className="mt-3"><Alert tone="error">{describeError(recovery.error)}</Alert></div>}
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <Button variant="secondary" loading={sending} disabled={!online} onClick={() => recovery.mutate(pending)}>
        Tiếp tục yêu cầu đã xác nhận
      </Button>
      <Link className="text-sm text-brand-600 underline" to={'sourceNumber' in command ? PATHS.transactions : PATHS.staff.counter}>Xem lịch sử / tra cứu</Link>
    </div>
    {!online && <p className="mt-2 text-sm">Đang mất mạng. Bạn có thể tiếp tục khi kết nối trở lại.</p>}
  </section>;
}
