import { IsIn } from 'class-validator';
import { AccountStatus } from '../../../domain/enums/account-status.enum';

export class UpdateAccountStatusRequest {
  @IsIn([AccountStatus.ACTIVE, AccountStatus.FROZEN]) status!: typeof AccountStatus.ACTIVE | typeof AccountStatus.FROZEN;
}
