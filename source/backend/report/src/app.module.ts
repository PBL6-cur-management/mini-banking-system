import { Module } from '@nestjs/common';
import { DatabaseModule } from './modules/database.module';
import { HealthModule } from './modules/health/health.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [DatabaseModule, HealthModule, ReportsModule],
})
export class AppModule {}
