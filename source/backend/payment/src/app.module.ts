import { Module } from '@nestjs/common';
import { DatabaseModule } from './modules/database.module';
import { HealthModule } from './modules/health/health.module';
import { PaymentsModule } from './features/payments/payments.module';

@Module({
  imports: [DatabaseModule, HealthModule, PaymentsModule],
})
export class AppModule {}
