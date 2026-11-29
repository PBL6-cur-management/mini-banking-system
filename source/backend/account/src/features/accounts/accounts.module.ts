import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserContextGuard } from '../../common/auth/user-context.guard';
import { Account } from '../../domain/account.entity';
import { Hold } from '../../domain/hold.entity';
import { Entry } from '../../domain/entry.entity';
import { CashOperation } from '../../domain/cash-operation.entity';
import { Beneficiary } from '../../domain/beneficiary.entity';
import { AccountAccess } from './account-access';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';

@Module({
  imports: [TypeOrmModule.forFeature([Account, Hold, Entry, CashOperation, Beneficiary])],
  controllers: [AccountsController],
  providers: [AccountsService, AccountAccess, UserContextGuard],
  exports: [AccountAccess],
})
export class AccountsModule {}
