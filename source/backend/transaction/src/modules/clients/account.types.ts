export interface CreateHoldRequest {
  transactionId: string;
  accountId: string;
  ownerId: string;
  amount: number;
  description: string;
}
export type HoldStatus = 'ACTIVE' | 'CAPTURED' | 'RELEASED';
export interface HoldDto {
  transactionId: string;
  accountId: string | null;
  accountNumber: string | null;
  amount: number;
  status: HoldStatus;
}
export interface InternalTransferRequest {
  transactionId: string;
  fromAccountId: string;
  ownerId: string;
  toAccountNumber: string;
  amount: number;
  description: string | null;
}
export interface InternalTransferResult {
  transactionId: string;
  fromAccountNumber: string;
  toAccountId: string;
  toAccountNumber: string;
  toOwnerId: string;
  toMaskedName: string;
}
export const HOLD_NOT_ACTIVE = 'HOLD_NOT_ACTIVE';
