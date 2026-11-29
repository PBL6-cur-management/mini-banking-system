import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';
import { ACCOUNT_NUMBER_PATTERN } from '../../accounts/account.constants';

export const NICKNAME_MAX_LENGTH = 50;
export class CreateBeneficiaryRequest {
  @Matches(ACCOUNT_NUMBER_PATTERN) accountNumber!: string;
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(1, NICKNAME_MAX_LENGTH) nickname!: string;
}
