import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { IsIn, IsNumber, IsOptional, IsString } from 'class-validator';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { TxnKind } from './domain/txn-kind';
import { RecoveryJob, RecoveryRunResult } from './recovery.job';
import { DailyTransferLimitResponse, sagaLimit, TransactionRepository } from './transaction.repository';

class SagasQuery {
  @IsOptional() @IsString() limit?: string;
  @IsOptional() @IsIn(Object.values(TxnKind)) kind?: TxnKind;
}

class RecoveryRequest {
  @IsOptional() @IsNumber() minAgeSeconds?: number;
}

@Controller('transactions')
export class OpsController {
  constructor(private readonly repo: TransactionRepository, private readonly recoveryJob: RecoveryJob) {}

  @Get('ops/sagas') @Auth(Role.STAFF)
  sagas(@Query() query: SagasQuery) {
    return this.repo.findRecentSagasWithHistory(sagaLimit(Number(query.limit)), query.kind);
  }

  @Post('ops/recovery/run') @Auth(Role.STAFF) @HttpCode(HttpStatus.OK)
  recover(@Body() body?: RecoveryRequest): Promise<RecoveryRunResult> {
    return this.recoveryJob.tick(Math.max(0, Math.min(3600, body?.minAgeSeconds ?? 5)));
  }

  @Get('limits/today') @Auth(Role.CUSTOMER)
  dailyUsage(@CurrentUser() user: UserContext): Promise<DailyTransferLimitResponse> {
    return this.repo.getDailyTransferUsage(user.id);
  }
}
