import { maskName } from '../../common/mask-name';
import { AccountStatus } from '../../domain/enums/account-status.enum';

export interface BeneficiaryDto {
  id: string; accountNumber: string; maskedName: string; nickname: string; accountStatus: AccountStatus; createdAt: string;
}
export interface BeneficiaryRow {
  id: string; account_number: string; owner_name: string; nickname: string; status: AccountStatus; created_at: Date;
}
export const BENEFICIARY_SELECT = `
  SELECT b.id, b.account_number, a.owner_name, b.nickname, a.status, b.created_at
    FROM beneficiaries b JOIN accounts a ON a.id = b.account_id`;
export function toBeneficiaryDto(row: BeneficiaryRow): BeneficiaryDto {
  return { id: row.id, accountNumber: row.account_number, maskedName: maskName(row.owner_name), nickname: row.nickname,
    accountStatus: row.status, createdAt: row.created_at.toISOString() };
}
