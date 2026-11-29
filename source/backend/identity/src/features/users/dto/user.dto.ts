import type { Role } from '../../../common/auth/user-context';
import type { UserStatus } from '../../../domain/enums/user-status.enum';

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: Role;
  status: UserStatus;
  createdAt: string;
}
