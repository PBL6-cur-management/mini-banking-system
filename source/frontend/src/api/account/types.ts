export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';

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

export type EntryType = 'DEBIT' | 'CREDIT' | 'DEPOSIT' | 'WITHDRAWAL';
export type CashOperationType = 'DEPOSIT' | 'WITHDRAWAL';
export interface ActiveHoldDto { transactionId: string; amount: number; createdAt: string }
export interface AccountDetailDto extends AccountDto { activeHolds: ActiveHoldDto[] }
export interface EntryDto {
  id: string; type: EntryType; amount: number; balanceAfter: number;
  referenceId: string; description: string | null; createdAt: string;
}
export interface AccountLookupDto { accountNumber: string; maskedName: string; status: AccountStatus }
export interface CashOperationDto {
  id: string; type: CashOperationType; accountId: string; accountNumber: string; amount: number;
  balanceAfter: number; staffId: string; note: string | null; createdAt: string;
}
export interface BeneficiaryDto {
  id: string; accountNumber: string; maskedName: string; nickname: string; accountStatus: AccountStatus; createdAt: string;
}
export interface CashOperationRequest { accountNumber: string; amount: number; note?: string }
export interface EntriesQuery { from?: string; to?: string; page?: number; pageSize?: number }
