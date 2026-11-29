import { CashOperationType } from '../../domain/enums/cash-operation-type.enum';

export interface CashOperationDto {
  id: string; type: CashOperationType; accountId: string; accountNumber: string; amount: number;
  balanceAfter: number; staffId: string; note: string | null; createdAt: string;
}
export interface CashRow {
  id: string; type: CashOperationType; account_id: string; account_number: string; amount: number;
  balance_after: number; staff_id: string; note: string | null; created_at: Date; request_hash: string;
}
export const CASH_SELECT = `
  SELECT c.id, c.type, c.account_id, a.account_number, c.amount, e.balance_after, c.staff_id, c.note,
         c.created_at, c.request_hash
    FROM cash_operations c
    JOIN accounts a ON a.id = c.account_id
    JOIN entries e ON e.reference_id = c.id AND e.account_id = c.account_id`;

export function toCashOperationDto(row: CashRow): CashOperationDto {
  return { id: row.id, type: row.type, accountId: row.account_id, accountNumber: row.account_number,
    amount: row.amount, balanceAfter: row.balance_after, staffId: row.staff_id, note: row.note,
    createdAt: row.created_at.toISOString() };
}
