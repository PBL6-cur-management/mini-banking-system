import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'bcryptjs';
import { Repository } from 'typeorm';
import { User } from '../../domain/user.entity';
import { BCRYPT_COST } from '../../features/auth/auth.constants';
import { SEED_USERS } from './seed-users';

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeedService.name);

  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async onApplicationBootstrap(): Promise<void> {
    if ((await this.users.count()) > 0) return;
    for (const s of SEED_USERS) {
      await this.users.insert({
        id: s.id,
        email: s.email,
        passwordHash: await hash(s.password, BCRYPT_COST),
        fullName: s.fullName,
        phone: s.phone,
        role: s.role,
      });
    }
    this.logger.log(`Seeded ${SEED_USERS.length} users`);
  }
}
