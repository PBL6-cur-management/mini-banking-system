import { Module } from '@nestjs/common';
import { UserContextGuard } from '../../common/auth/user-context.guard';
import { BeneficiariesController } from './beneficiaries.controller';
import { BeneficiariesService } from './beneficiaries.service';

@Module({ controllers: [BeneficiariesController], providers: [BeneficiariesService, UserContextGuard] })
export class BeneficiariesModule {}
