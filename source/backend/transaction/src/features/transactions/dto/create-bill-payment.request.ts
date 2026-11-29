import { IsInt, IsPositive, IsString, IsUUID, Length, Max } from 'class-validator';
import { BILL_CODE_MAX_LENGTH, BILLER_CODE_MAX_LENGTH } from '../transaction.constants';

export class CreateBillPaymentRequest {
  @IsUUID() fromAccountId!: string;
  @IsString() @Length(1, BILLER_CODE_MAX_LENGTH) billerCode!: string;
  @IsString() @Length(1, BILL_CODE_MAX_LENGTH) billCode!: string;
  @IsInt() @IsPositive() @Max(Number.MAX_SAFE_INTEGER) amount!: number;
}
