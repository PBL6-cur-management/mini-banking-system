import { Module } from '@nestjs/common';
import { CashModule } from '../../features/cash/cash.module';
import { SeedService } from './seed.service';

@Module({ imports: [CashModule], providers: [SeedService] })
export class SeedModule {}
