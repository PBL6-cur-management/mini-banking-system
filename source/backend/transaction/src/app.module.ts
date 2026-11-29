import { Module } from '@nestjs/common';
import { DatabaseModule } from './modules/database.module';
import { HealthModule } from './modules/health/health.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { TransactionsModule } from './features/transactions/transactions.module';

@Module({
  imports: [DatabaseModule, MessagingModule, TransactionsModule, HealthModule],
})
export class AppModule {}
