import type { EntryType } from '../../api/account/types';

export const ENTRY_DIRECTION: Record<EntryType, 'IN' | 'OUT'> = { DEBIT: 'OUT', WITHDRAWAL: 'OUT', CREDIT: 'IN', DEPOSIT: 'IN' };
export const ENTRY_TYPE_LABEL: Record<EntryType, string> = {
  DEBIT: 'Chuyển đi / Thanh toán', CREDIT: 'Nhận tiền', DEPOSIT: 'Nộp tiền mặt', WITHDRAWAL: 'Rút tiền mặt',
};
