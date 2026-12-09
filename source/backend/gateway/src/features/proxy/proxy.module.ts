import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../../common/auth/auth.module';
import { OpsModule } from '../ops/ops.module';
import { LOGIN_THROTTLE } from './login-throttle';
import { ProxyController } from './proxy.controller';
import { ProxyService } from './proxy.service';

@Module({
  imports: [AuthModule, OpsModule, ThrottlerModule.forRoot([LOGIN_THROTTLE])],
  controllers: [ProxyController],
  providers: [ProxyService],
})
export class ProxyModule {}
