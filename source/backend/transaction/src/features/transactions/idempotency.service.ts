import { Injectable } from '@nestjs/common';
import { canonicalJson, sha256Hex } from '../../common/hash';
import { TransactionRow } from './domain/transaction-row';
import { TxnKind } from './domain/txn-kind';
import { CreateBillPaymentRequest } from './dto/create-bill-payment.request';
import { CreateTransferRequest } from './dto/create-transfer.request';
import { idempotencyConflict } from './transaction-errors';
import { TransactionRepository } from './transaction.repository';

export interface Begun {
  row: TransactionRow;
  created: boolean;
}

@Injectable()
export class IdempotencyService {
  constructor(private readonly repo: TransactionRepository) {}

  async begin(userId: string, key: string, kind: TxnKind, body: CreateTransferRequest | CreateBillPaymentRequest): Promise<Begun> {
    const requestHash = sha256Hex(canonicalJson({ kind, ...body }));
    const isTransfer = body instanceof CreateTransferRequest;
    const result = await this.repo.createIdempotent({
      userId, key, requestHash, kind, amount: body.amount, fromAccountId: body.fromAccountId,
      toAccountNumber: isTransfer ? body.toAccountNumber : null,
      billerCode: isTransfer ? null : body.billerCode,
      billCode: isTransfer ? null : body.billCode,
      description: isTransfer ? body.description ?? null : null,
    });
    if (!result.created && result.row.request_hash !== requestHash) throw idempotencyConflict();
    return result;
  }
}
