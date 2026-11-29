import { Transform } from 'class-transformer';
import { IsString } from 'class-validator';

export class LoginRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  email: string;

  @IsString()
  password: string;
}
