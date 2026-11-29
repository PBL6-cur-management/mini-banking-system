import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { BillLookupQuery, CreateSavedBillRequest, InternalPaymentRequest } from './payment.dto';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('billers')
  @Auth()
  billers() {
    return this.payments.billers();
  }

  @Get('bills')
  @Auth(Role.CUSTOMER)
  lookup(@Query() query: BillLookupQuery) {
    return this.payments.lookup(query);
  }

  @Get('saved-bills')
  @Auth(Role.CUSTOMER)
  saved(@CurrentUser() user: UserContext) {
    return this.payments.saved(user.id);
  }

  @Post('saved-bills')
  @Auth(Role.CUSTOMER)
  save(@CurrentUser() user: UserContext, @Body() body: CreateSavedBillRequest) {
    return this.payments.save(user.id, body);
  }

  @Delete('saved-bills/:id')
  @Auth(Role.CUSTOMER)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: UserContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.remove(user.id, id);
  }

  @Post('internal/payments')
  @HttpCode(HttpStatus.OK)
  pay(@Body() body: InternalPaymentRequest) {
    return this.payments.pay(body);
  }

  @Post('internal/payments/:transactionId/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Param('transactionId', ParseUUIDPipe) transactionId: string) {
    return this.payments.resolve(transactionId);
  }
}
