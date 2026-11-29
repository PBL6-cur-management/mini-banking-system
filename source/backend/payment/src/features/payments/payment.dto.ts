import { Transform } from 'class-transformer';
import { IsInt, IsPositive, IsString, IsUUID, Length, Max } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

export class BillLookupQuery {
  @IsString() @Length(1, 10) billerCode!: string;
  @IsString() @Length(1, 20) customerCode!: string;
}

export class CreateSavedBillRequest extends BillLookupQuery {
  @Transform(trim) @IsString() @Length(1, 50) nickname!: string;
}

export class InternalPaymentRequest {
  @IsUUID() transactionId!: string;
  @IsString() @Length(1, 10) billerCode!: string;
  @IsString() @Length(1, 20) billCode!: string;
  @IsInt() @IsPositive() @Max(Number.MAX_SAFE_INTEGER) amount!: number;
}

export type DeclineReason = 'PAYMENT_DECLINED' | 'BILL_ALREADY_PAID' | 'BILL_NOT_FOUND' | 'AMOUNT_MISMATCH';
export interface PaymentResultDto {
  transactionId: string;
  status: 'SUCCEEDED' | 'DECLINED' | 'CANCELLED';
  reason: DeclineReason | null;
  providerRef: string | null;
}

export interface BillDto {
  billCode: string;
  period: string;
  amount: number;
  status: 'UNPAID' | 'PAID';
  paidAt: string | null;
}
export interface BillLookupDto {
  billerCode: string;
  customerCode: string;
  customerName: string;
  bills: BillDto[];
}
export interface SavedBillDto {
  id: string;
  billerCode: string;
  customerCode: string;
  customerName: string;
  nickname: string;
  unpaidCount: number;
  createdAt: string;
}
