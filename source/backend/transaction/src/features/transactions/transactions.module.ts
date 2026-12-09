import { Module } from '@nestjs/common';
import { ClientsModule } from '../../modules/clients/clients.module';
import { BillPaymentSaga } from './bill-payment.saga';
import { IdempotencyService } from './idempotency.service';
import { OpsController } from './ops.controller';
import { RecoveryJob } from './recovery.job';
import { TransactionQueryService } from './transaction-query.service';
import { TransactionRepository } from './transaction.repository';
import { TransactionsController } from './transactions.controller';
import { TransferService } from './transfer.service';

@Module({
  imports: [ClientsModule],
  controllers: [OpsController, TransactionsController],
  providers: [TransactionRepository, IdempotencyService, TransferService, BillPaymentSaga, TransactionQueryService, RecoveryJob],
})
export class TransactionsModule {}
