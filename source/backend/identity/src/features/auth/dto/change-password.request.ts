import { IsNotEmpty, IsString, Length } from 'class-validator';
import { PASSWORD_MAX, PASSWORD_MIN } from './register.request';

export class ChangePasswordRequest {
  @IsString() @IsNotEmpty()
  currentPassword: string;

  @IsString() @Length(PASSWORD_MIN, PASSWORD_MAX)
  newPassword: string;
}
