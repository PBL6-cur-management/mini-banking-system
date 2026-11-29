import { HoldStatus } from '../../domain/enums/hold-status.enum';

export interface HoldDto {
  transactionId: string; accountId: string | null; accountNumber: string | null; amount: number; status: HoldStatus;
}
export interface HoldRow {
  transaction_id: string; account_id: string | null; account_number: string | null; amount: number; status: HoldStatus;
}
export const HOLD_SELECT = `
  SELECT h.transaction_id, h.account_id, a.account_number, h.amount, h.status, h.description
    FROM holds h LEFT JOIN accounts a ON a.id = h.account_id`;
export function toHoldDto(row: HoldRow): HoldDto {
  return { transactionId: row.transaction_id, accountId: row.account_id, accountNumber: row.account_number,
    amount: row.amount, status: row.status };
}
