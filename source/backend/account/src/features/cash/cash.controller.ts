import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { IdempotencyKey, IDEMPOTENT_REPLAYED_HEADER } from '../../common/idempotency-key.decorator';
import { RequestId } from '../../common/request-id.decorator';
import { CashResult, CashService } from './cash.service';
import { CashOperationRequest } from './dto/cash-operation.request';

@Controller('accounts')
export class CashController {
  constructor(private readonly cash: CashService) {}

  @Post('deposits') @Auth(Role.STAFF)
  deposit(@CurrentUser() staff: UserContext, @IdempotencyKey() key: string, @Body() body: CashOperationRequest,
    @RequestId() requestId: string | null, @Res({ passthrough: true }) response: Response) {
    return this.cash.deposit(staff.id, key, body, requestId).then((result) => this.reply(response, result));
  }
  @Post('withdrawals') @Auth(Role.STAFF)
  withdraw(@CurrentUser() staff: UserContext, @IdempotencyKey() key: string, @Body() body: CashOperationRequest,
    @RequestId() requestId: string | null, @Res({ passthrough: true }) response: Response) {
    return this.cash.withdraw(staff.id, key, body, requestId).then((result) => this.reply(response, result));
  }
  private reply(response: Response, result: CashResult) {
    response.status(result.replayed ? HttpStatus.OK : HttpStatus.CREATED);
    if (result.replayed) response.setHeader(IDEMPOTENT_REPLAYED_HEADER, 'true');
    return result.dto;
  }
}
