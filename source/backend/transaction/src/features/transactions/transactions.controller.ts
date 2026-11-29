import { Body, Controller, Get, HttpStatus, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { IDEMPOTENT_REPLAYED_HEADER, IdempotencyKey } from '../../common/idempotency-key.decorator';
import { RequestId } from '../../common/request-id.decorator';
import { BillPaymentSaga } from './bill-payment.saga';
import { Actor } from './domain/actor';
import { TransactionRow } from './domain/transaction-row';
import { TxnKind } from './domain/txn-kind';
import { isFinal } from './domain/txn-status';
import { CreateBillPaymentRequest } from './dto/create-bill-payment.request';
import { CreateTransferRequest } from './dto/create-transfer.request';
import { TransactionDto } from './dto/transaction.dto';
import { TransactionsQuery } from './dto/transactions.query';
import { IdempotencyService } from './idempotency.service';
import { transactionIdPipe } from './transaction-errors';
import { TransactionQueryService } from './transaction-query.service';
import { assertAmountWithinLimits } from './transaction-limits';
import { toTransactionDto } from './transaction.mapper';
import { TransferService } from './transfer.service';

@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly idem: IdempotencyService,
    private readonly transfers: TransferService,
    private readonly bills: BillPaymentSaga,
    private readonly queries: TransactionQueryService,
  ) {}

  @Post('transfers') @Auth(Role.CUSTOMER)
  async transfer(
    @CurrentUser() user: UserContext, @IdempotencyKey() key: string, @Body() body: CreateTransferRequest,
    @RequestId() requestId: string | null, @Res({ passthrough: true }) res: Response,
  ): Promise<TransactionDto> {
    assertAmountWithinLimits(body.amount);
    const { row, created } = await this.idem.begin(user.id, key, TxnKind.TRANSFER, body);
    const result = created ? await this.transfers.advance(row, Actor.REQUEST, requestId) : row;
    return respond(res, result, !created);
  }

  @Post('bill-payments') @Auth(Role.CUSTOMER)
  async billPayment(
    @CurrentUser() user: UserContext, @IdempotencyKey() key: string, @Body() body: CreateBillPaymentRequest,
    @RequestId() requestId: string | null, @Res({ passthrough: true }) res: Response,
  ): Promise<TransactionDto> {
    assertAmountWithinLimits(body.amount);
    const { row, created } = await this.idem.begin(user.id, key, TxnKind.BILL_PAYMENT, body);
    const result = created ? await this.bills.advance(row, Actor.REQUEST, requestId) : row;
    return respond(res, result, !created);
  }

  @Get() @Auth(Role.CUSTOMER, Role.STAFF)
  list(@CurrentUser() user: UserContext, @Query() q: TransactionsQuery) { return this.queries.list(user, q); }

  @Get(':id') @Auth(Role.CUSTOMER, Role.STAFF)
  get(@CurrentUser() user: UserContext, @Param('id', transactionIdPipe) id: string) { return this.queries.get(user, id); }
}

function respond(res: Response, t: TransactionRow, replayed: boolean): TransactionDto {
  const final = isFinal(t.status);
  res.status(!final ? HttpStatus.ACCEPTED : replayed ? HttpStatus.OK : HttpStatus.CREATED);
  if (replayed) res.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
  return toTransactionDto(t);
}
