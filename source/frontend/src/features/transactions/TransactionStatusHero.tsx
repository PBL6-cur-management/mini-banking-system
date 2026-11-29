import { CircleCheck, CircleX, Loader2 } from 'lucide-react';
import { Link } from 'react-router';
import type { TransactionDto } from '../../api/transaction/types';
import { PATHS } from '../../app/paths';
import { FAILURE_REASON_LABEL, TXN_STATUS_LABEL } from '../../shared/labels/transaction-labels';
import { MoneyText } from '../../shared/ui/MoneyText';

export function TransactionStatusHero({ transaction: t, pollingGaveUp }: { transaction: TransactionDto; pollingGaveUp: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 pb-4">
      {t.status === 'COMPLETED' && <><CircleCheck className="size-14 text-credit" /><p className="text-lg font-semibold">Giao dịch thành công</p></>}
      {t.status === 'FAILED' && (
        <><CircleX className="size-14 text-debit" />
          <p className="text-lg font-semibold">Giao dịch thất bại</p>
          {t.failureReason && <p className="text-sm text-gray-600">{FAILURE_REASON_LABEL[t.failureReason]}</p>}</>
      )}
      {t.status !== 'COMPLETED' && t.status !== 'FAILED' && (
        <><Loader2 className="size-14 animate-spin text-brand-600" />
          <p className="text-lg font-semibold">{TXN_STATUS_LABEL[t.status]}</p>
          {pollingGaveUp && (
            <p className="text-sm text-gray-600">
              Giao dịch đang được xử lý — kiểm tra lại trong <Link className="text-brand-600 underline" to={PATHS.transactions}>Lịch sử</Link>
            </p>
          )}</>
      )}
      <MoneyText amount={t.amount} sign="OUT" className="text-3xl font-semibold" />
    </div>
  );
}
