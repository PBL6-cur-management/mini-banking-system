import { Module } from '@nestjs/common';
import { UserContextGuard } from '../../common/auth/user-context.guard';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({ controllers: [PaymentsController], providers: [PaymentsService, UserContextGuard] })
export class PaymentsModule {}
