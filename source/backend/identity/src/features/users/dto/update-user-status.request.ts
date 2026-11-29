import { IsIn } from 'class-validator';
import { UserStatus } from '../../../domain/enums/user-status.enum';

export class UpdateUserStatusRequest {
  @IsIn(Object.values(UserStatus))
  status: UserStatus;
}
