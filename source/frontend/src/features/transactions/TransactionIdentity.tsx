import { Receipt } from 'lucide-react';
import type { TransactionDto } from '../../api/transaction/types';
import { Avatar } from '../../shared/ui/Avatar';
import { MoneyText } from '../../shared/ui/MoneyText';

export function TransactionIdentity({ transaction: t }: { transaction: TransactionDto }) {
  return t.kind === 'TRANSFER' ? <Avatar name={t.toMaskedName ?? t.toAccountNumber ?? 'Chuyển tiền'} /> :
    <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#eefaf8] text-credit"><Receipt className="size-[18px]" /></span>;
}
export function TransactionAmount({ transaction: t }: { transaction: Pick<TransactionDto, 'status' | 'amount'> }) {
  const completed = t.status === 'COMPLETED';
  return <div className="text-right"><MoneyText amount={t.amount} sign={completed ? 'OUT' : undefined} className={`whitespace-nowrap text-sm font-semibold ${completed ? '' : 'text-gray-600'}`} />{!completed && <p className="mt-1 text-[11px] text-gray-500">Số tiền yêu cầu</p>}</div>;
}
