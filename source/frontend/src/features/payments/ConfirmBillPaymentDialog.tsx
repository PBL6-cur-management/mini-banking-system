import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { AccountDto } from '../../api/account/types';
import type { BillDto, BillLookupDto } from '../../api/payment/types';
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
import { BILLS_QUERY_KEY, SAVED_BILLS_QUERY_KEY } from './payment-queries';

export interface PaymentDraft { source: AccountDto; lookup: BillLookupDto; bill: BillDto }

export function ConfirmBillPaymentDialog({ draft, onBack }: { draft: PaymentDraft; onBack: () => void }) {
  const [key] = useState(newIdempotencyKey);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { source, lookup, bill } = draft;
  const pay = useMutation({
    mutationFn: () => submitOperation({ kind: 'BILL_PAYMENT', sourceNumber: source.accountNumber, body: { fromAccountId: source.id, billerCode: lookup.billerCode, billCode: bill.billCode, amount: bill.amount } }, key),
    onSuccess: ({ data, replayed }) => {
      qc.setQueryData(transactionQueryKey(data.id), data);
      for (const queryKey of [ACCOUNTS_QUERY_KEY, DASHBOARD_QUERY_KEY, TRANSACTIONS_QUERY_KEY, BILLS_QUERY_KEY, SAVED_BILLS_QUERY_KEY]) {
        void qc.invalidateQueries({ queryKey });
      }
      navigate(PATHS.transactionResult(data.id), { replace: true, state: { replayed } });
    },
  });
  return <Modal open title="Xác nhận thanh toán" onClose={pay.isPending ? () => undefined : onBack}>
    <dl className="space-y-3 text-sm">
      <div><dt className="text-gray-500">Từ tài khoản</dt><dd>{source.accountNumber}</dd></div>
      <div><dt className="text-gray-500">Nhà cung cấp · mã khách hàng</dt><dd>{lookup.billerCode} · {lookup.customerCode}</dd><dd>{lookup.customerName}</dd></div>
      <div><dt className="text-gray-500">Hóa đơn · kỳ</dt><dd>{bill.billCode} · {bill.period}</dd></div>
      <div><dt className="text-gray-500">Số tiền thanh toán</dt><dd className="text-2xl font-semibold">{formatVnd(bill.amount)}</dd></div>
    </dl>
    {pay.isError && <div className="mt-4"><Alert tone="error">{describeError(pay.error, { LIMIT_EXCEEDED: `Số tiền phải từ ${formatVnd(TXN_MIN_AMOUNT)} đến ${formatVnd(TXN_MAX_AMOUNT)}.` })}</Alert></div>}
    <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={onBack} disabled={pay.isPending}>Quay lại</Button>
      <Button onClick={() => pay.mutate()} loading={pay.isPending}>{pay.isError ? 'Thử lại thanh toán' : 'Xác nhận thanh toán'}</Button></div>
  </Modal>;
}
