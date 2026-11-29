import '../common/int8';
import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { config } from '../config';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: config.db.host,
      port: config.db.port,
      database: config.db.name,
      username: config.db.user,
      password: config.db.password,
      autoLoadEntities: true,
      synchronize: false,
      migrations: [join(__dirname, '..', 'migrations', '*.js')],
      migrationsRun: true,
    }),
  ],
})
export class DatabaseModule {}
