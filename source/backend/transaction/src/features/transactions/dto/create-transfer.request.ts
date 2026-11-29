import { IsInt, IsOptional, IsPositive, IsString, IsUUID, Matches, Max, MaxLength } from 'class-validator';
import { ACCOUNT_NUMBER_PATTERN, DESCRIPTION_MAX_LENGTH } from '../transaction.constants';

export class CreateTransferRequest {
  @IsUUID() fromAccountId!: string;
  @Matches(ACCOUNT_NUMBER_PATTERN) toAccountNumber!: string;
  // Positive int only: the amount limits are a 422 from the service, not a 400 from here.
  @IsInt() @IsPositive() @Max(Number.MAX_SAFE_INTEGER) amount!: number;
  @IsOptional() @IsString() @MaxLength(DESCRIPTION_MAX_LENGTH) description?: string;
}
