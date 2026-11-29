import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { AccountsService } from './accounts.service';
import { accountNotFound } from './account-errors';
import { ListAccountsQuery } from './dto/list-accounts.query';
import { EntriesQuery } from './dto/entries.query';
import { LookupQuery } from './dto/lookup.query';
import { UpdateAccountStatusRequest } from './dto/update-account-status.request';

export const accountIdPipe = new ParseUUIDPipe({ exceptionFactory: accountNotFound });

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Post() @Auth(Role.CUSTOMER) @HttpCode(HttpStatus.CREATED)
  open(@CurrentUser() user: UserContext) { return this.accounts.open(user); }

  @Get() @Auth(Role.CUSTOMER, Role.STAFF)
  list(@CurrentUser() user: UserContext, @Query() query: ListAccountsQuery) { return this.accounts.list(user, query); }

  @Get('lookup') @Auth()
  lookup(@Query() query: LookupQuery) { return this.accounts.lookup(query.number); }

  @Get(':id') @Auth(Role.CUSTOMER, Role.STAFF)
  detail(@CurrentUser() user: UserContext, @Param('id', accountIdPipe) id: string) { return this.accounts.detail(user, id); }

  @Get(':id/entries') @Auth(Role.CUSTOMER, Role.STAFF)
  entries(@CurrentUser() user: UserContext, @Param('id', accountIdPipe) id: string, @Query() query: EntriesQuery) {
    return this.accounts.entries(user, id, query);
  }

  @Post(':id/close') @Auth(Role.CUSTOMER) @HttpCode(HttpStatus.OK)
  close(@CurrentUser() user: UserContext, @Param('id', accountIdPipe) id: string) { return this.accounts.close(user, id); }

  @Patch(':id/status') @Auth(Role.STAFF)
  setStatus(@Param('id', accountIdPipe) id: string, @Body() body: UpdateAccountStatusRequest) {
    return this.accounts.setStatus(id, body.status);
  }
}
