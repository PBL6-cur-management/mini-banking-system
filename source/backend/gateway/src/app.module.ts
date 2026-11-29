import { Module } from '@nestjs/common';
import { DashboardModule } from './features/dashboard/dashboard.module';
import { ProxyModule } from './features/proxy/proxy.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [HealthModule, DashboardModule, ProxyModule],
})
export class AppModule {}
