import { z } from 'zod';
import { TXN_DESCRIPTION_MAX_LENGTH, TXN_MAX_AMOUNT, TXN_MIN_AMOUNT } from '../../api/transaction/limits';
import { formatVnd } from '../../shared/format/money';

export const TRANSFER_PREFILL_PARAM = 'to';

export const transferSchema = z.object({
  fromAccountId: z.string().uuid({ message: 'Chọn tài khoản nguồn' }),
  toAccountNumber: z.string().regex(/^\d{10}$/, 'Số tài khoản gồm 10 chữ số'),
  amount: z.number().int()
    .min(TXN_MIN_AMOUNT, `Tối thiểu ${formatVnd(TXN_MIN_AMOUNT)}`)
    .max(TXN_MAX_AMOUNT, `Tối đa ${formatVnd(TXN_MAX_AMOUNT)} mỗi giao dịch`),
  description: z.string().trim().max(TXN_DESCRIPTION_MAX_LENGTH).optional(),
});
export type TransferValues = z.infer<typeof transferSchema>;
