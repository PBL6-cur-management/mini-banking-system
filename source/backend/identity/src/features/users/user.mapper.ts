import type { User } from '../../domain/user.entity';
import type { UserDto } from './dto/user.dto';

export function toUserDto(u: User): UserDto {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt.toISOString(),
  };
}
