import { Module } from '@nestjs/common';
import { AuthModule } from '../../common/auth/auth.module';
import { CircuitBreakerService } from './circuit-breaker.service';
import { OpsController } from './ops.controller';
import { OpsService } from './ops.service';

@Module({
  imports: [AuthModule],
  controllers: [OpsController],
  providers: [CircuitBreakerService, OpsService],
  exports: [CircuitBreakerService],
})
export class OpsModule {}
