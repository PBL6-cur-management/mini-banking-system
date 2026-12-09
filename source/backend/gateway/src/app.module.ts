import { Module } from '@nestjs/common';
import { DashboardModule } from './features/dashboard/dashboard.module';
import { OpsModule } from './features/ops/ops.module';
import { ProxyModule } from './features/proxy/proxy.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [HealthModule, DashboardModule, OpsModule, ProxyModule],
})
export class AppModule {}
