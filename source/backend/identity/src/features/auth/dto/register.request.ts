import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

export const PHONE_PATTERN = /^0\d{9}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // bcrypt ignores bytes past 72

export class RegisterRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail() @MaxLength(255)
  email: string;

  @IsString() @Length(PASSWORD_MIN, PASSWORD_MAX)
  password: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @Length(1, 100)
  fullName: string;

  @Matches(PHONE_PATTERN)
  phone: string;
}
