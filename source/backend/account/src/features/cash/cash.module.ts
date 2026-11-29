import { Module } from '@nestjs/common';
import { UserContextGuard } from '../../common/auth/user-context.guard';
import { CashController } from './cash.controller';
import { CashService } from './cash.service';

@Module({ controllers: [CashController], providers: [CashService, UserContextGuard], exports: [CashService] })
export class CashModule {}
