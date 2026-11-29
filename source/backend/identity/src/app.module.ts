import { Module } from '@nestjs/common';
import { AuthModule } from './features/auth/auth.module';
import { UsersModule } from './features/users/users.module';
import { DatabaseModule } from './modules/database.module';
import { HealthModule } from './modules/health/health.module';
import { SeedModule } from './modules/seed/seed.module';

@Module({
  imports: [DatabaseModule, HealthModule, AuthModule, UsersModule, SeedModule],
})
export class AppModule {}
