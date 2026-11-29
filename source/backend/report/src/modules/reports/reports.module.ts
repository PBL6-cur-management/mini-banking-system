import { Module } from '@nestjs/common';
import { UserContextGuard } from '../../common/auth/user-context.guard';
import { ActivityRecorder, SummaryJob } from './activity-recorder';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
@Module({
  controllers: [ReportController],
  providers: [ReportService, ActivityRecorder, SummaryJob, UserContextGuard],
  exports: [ActivityRecorder],
})
export class ReportsModule {}
