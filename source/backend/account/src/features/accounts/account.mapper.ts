import { AccountStatus } from '../../domain/enums/account-status.enum';
import { EntryType } from '../../domain/enums/entry-type.enum';

export interface EntryRow {
  id: string; type: EntryType; amount: number; balance_after: number;
  reference_id: string; description: string | null; created_at: Date;
}

export interface EntryDto {
  id: string; type: EntryType; amount: number; balanceAfter: number;
  referenceId: string; description: string | null; createdAt: string;
}

export function toEntryDto(row: EntryRow): EntryDto {
  return { id: row.id, type: row.type, amount: row.amount, balanceAfter: row.balance_after,
    referenceId: row.reference_id, description: row.description, createdAt: row.created_at.toISOString() };
}

export interface AccountRow {
  id: string;
  account_number: string;
  owner_id: string;
  owner_name: string;
  status: AccountStatus;
  balance: number;
  available_balance: number;
  created_at: Date;
  closed_at: Date | null;
}

export interface AccountDto {
  id: string;
  accountNumber: string;
  ownerId: string;
  ownerName: string;
  status: AccountStatus;
  balance: number;
  availableBalance: number;
  createdAt: string;
  closedAt: string | null;
}

export const ACCOUNT_COLUMNS =
  'id, account_number, owner_id, owner_name, status, balance, available_balance, created_at, closed_at';

export interface AccountDetailDto extends AccountDto {
  activeHolds: { transactionId: string; amount: number; createdAt: string }[];
}

export function toAccountDto(row: AccountRow): AccountDto {
  return {
    id: row.id, accountNumber: row.account_number, ownerId: row.owner_id, ownerName: row.owner_name,
    status: row.status, balance: row.balance, availableBalance: row.available_balance,
    createdAt: row.created_at.toISOString(), closedAt: row.closed_at?.toISOString() ?? null,
  };
}
