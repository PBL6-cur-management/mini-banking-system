import { Matches } from 'class-validator';
import { PHONE_PATTERN } from '../../auth/dto/register.request';

export class UpdateProfileRequest {
  @Matches(PHONE_PATTERN)
  phone: string;
}
