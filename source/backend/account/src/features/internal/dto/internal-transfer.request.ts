import { IsInt, IsOptional, IsPositive, IsString, IsUUID, Matches, Max, MaxLength } from 'class-validator';
import { ACCOUNT_NUMBER_PATTERN } from '../../accounts/account.constants';
import { DESCRIPTION_MAX_LENGTH } from './create-hold.request';

export class InternalTransferRequest {
  @IsUUID() transactionId!: string;
  @IsUUID() fromAccountId!: string;
  @IsUUID() ownerId!: string;
  @Matches(ACCOUNT_NUMBER_PATTERN) toAccountNumber!: string;
  @IsInt() @IsPositive() @Max(Number.MAX_SAFE_INTEGER) amount!: number;
  @IsOptional() @IsString() @MaxLength(DESCRIPTION_MAX_LENGTH) description!: string | null;
}
