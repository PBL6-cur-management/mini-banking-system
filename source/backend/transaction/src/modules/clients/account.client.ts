import { Injectable } from '@nestjs/common';
import { config } from '../../config';
import { CreateHoldRequest, HoldDto, InternalTransferRequest, InternalTransferResult } from './account.types';
import { postInternal } from './internal-http';

@Injectable()
export class AccountClient {
  transfer(req: InternalTransferRequest, requestId: string | null) {
    return postInternal<InternalTransferResult>(config.accountUrl, '/internal/transfers', req, requestId);
  }

  createHold(req: CreateHoldRequest, requestId: string | null) {
    return postInternal<HoldDto>(config.accountUrl, '/internal/holds', req, requestId);
  }

  capture(transactionId: string, requestId: string | null) {
    return postInternal<HoldDto>(config.accountUrl, `/internal/holds/${transactionId}/capture`, undefined, requestId);
  }

  release(transactionId: string, requestId: string | null) {
    return postInternal<HoldDto>(config.accountUrl, `/internal/holds/${transactionId}/release`, undefined, requestId);
  }
}
