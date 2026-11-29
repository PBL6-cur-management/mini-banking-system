import { IsInt, IsPositive, IsString, IsUUID, Max, MaxLength } from 'class-validator';

export const DESCRIPTION_MAX_LENGTH = 140;
export class CreateHoldRequest {
  @IsUUID() transactionId!: string;
  @IsUUID() accountId!: string;
  @IsUUID() ownerId!: string;
  @IsInt() @IsPositive() @Max(Number.MAX_SAFE_INTEGER) amount!: number;
  @IsString() @MaxLength(DESCRIPTION_MAX_LENGTH) description!: string;
}
