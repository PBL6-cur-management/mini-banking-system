import { Module } from '@nestjs/common';
import { AccountClient } from './account.client';
import { PaymentClient } from './payment.client';

@Module({ providers: [AccountClient, PaymentClient], exports: [AccountClient, PaymentClient] })
export class ClientsModule {}
