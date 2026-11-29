import type { UserDto } from '../../users/dto/user.dto';

export interface TokenPairDto {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: UserDto;
}
