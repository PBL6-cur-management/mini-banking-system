import { Module } from '@nestjs/common';
import { AuthModule } from '../../common/auth/auth.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { UpstreamClient } from './upstream-client';

@Module({
  imports: [AuthModule],
  controllers: [DashboardController],
  providers: [DashboardService, UpstreamClient],
})
export class DashboardModule {}
