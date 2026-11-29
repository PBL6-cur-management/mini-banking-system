import { Injectable } from '@nestjs/common';
import { config } from '../../config';
import { postInternal } from './internal-http';
import { InternalPaymentRequest, PaymentResultDto } from './payment.types';

@Injectable()
export class PaymentClient {
  pay(req: InternalPaymentRequest, requestId: string | null) {
    return postInternal<PaymentResultDto>(config.paymentUrl, '/internal/payments', req, requestId);
  }

  resolve(transactionId: string, requestId: string | null) {
    return postInternal<PaymentResultDto>(config.paymentUrl, `/internal/payments/${transactionId}/resolve`, undefined, requestId);
  }
}
