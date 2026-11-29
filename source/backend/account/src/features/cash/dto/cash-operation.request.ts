import { IsInt, IsOptional, IsPositive, IsString, Matches, Max, MaxLength } from 'class-validator';
import { ACCOUNT_NUMBER_PATTERN } from '../../accounts/account.constants';

export const NOTE_MAX_LENGTH = 140;
export class CashOperationRequest {
  @Matches(ACCOUNT_NUMBER_PATTERN) accountNumber!: string;
  @IsInt() @IsPositive() @Max(Number.MAX_SAFE_INTEGER) amount!: number;
  @IsOptional() @IsString() @MaxLength(NOTE_MAX_LENGTH) note?: string;
}
