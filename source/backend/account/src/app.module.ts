import { Module } from '@nestjs/common';
import { DatabaseModule } from './modules/database.module';
import { HealthModule } from './modules/health/health.module';
import { AccountsModule } from './features/accounts/accounts.module';
import { MessagingModule } from './modules/messaging/messaging.module';
import { CashModule } from './features/cash/cash.module';
import { SeedModule } from './modules/seed/seed.module';
import { InternalModule } from './features/internal/internal.module';
import { BeneficiariesModule } from './features/beneficiaries/beneficiaries.module';

@Module({
  imports: [DatabaseModule, MessagingModule, HealthModule, CashModule, AccountsModule, SeedModule, InternalModule, BeneficiariesModule],
})
export class AppModule {}
