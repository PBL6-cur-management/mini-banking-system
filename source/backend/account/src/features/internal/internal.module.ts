import { Module } from '@nestjs/common';
import { HoldsController } from './holds.controller';
import { HoldsService } from './holds.service';
import { TransfersController } from './transfers.controller';
import { TransfersService } from './transfers.service';

@Module({ controllers: [HoldsController, TransfersController], providers: [HoldsService, TransfersService] })
export class InternalModule {}
