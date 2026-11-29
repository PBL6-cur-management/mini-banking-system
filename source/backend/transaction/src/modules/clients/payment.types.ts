export interface InternalPaymentRequest {
  transactionId: string;
  billerCode: string;
  billCode: string;
  amount: number;
}
export type PaymentStatus = 'SUCCEEDED' | 'DECLINED' | 'CANCELLED';
export interface PaymentResultDto {
  transactionId: string;
  status: PaymentStatus;
  reason: 'PAYMENT_DECLINED' | 'BILL_ALREADY_PAID' | 'BILL_NOT_FOUND' | 'AMOUNT_MISMATCH' | null;
  providerRef: string | null;
}
