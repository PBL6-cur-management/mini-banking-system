import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { Role } from '../../common/auth/user-context';
import { ErrorCode } from '../../common/error-codes';
import type { Page } from '../../common/page';
import type { UserStatus } from '../../domain/enums/user-status.enum';
import { User } from '../../domain/user.entity';
import type { UserDto } from './dto/user.dto';
import type { ListUsersQuery } from './dto/list-users.query';
import { toUserDto } from './user.mapper';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  async search(query: ListUsersQuery): Promise<Page<UserDto>> {
    const qb = this.users.createQueryBuilder('u').where('u.role = :role', { role: Role.CUSTOMER });
    const searchTerm = query.q?.trim();
    if (searchTerm) {
      qb.andWhere(
        new Brackets((w) => {
          w.where(`u.email LIKE :emailPrefix ESCAPE '\\'`, { emailPrefix: `${escapeLike(searchTerm.toLowerCase())}%` })
            .orWhere(`u.phone LIKE :phonePrefix ESCAPE '\\'`, { phonePrefix: `${escapeLike(searchTerm)}%` })
            .orWhere(`u.fullName ILIKE :pattern ESCAPE '\\'`, { pattern: `%${escapeLike(searchTerm)}%` });
        }),
      );
    }
    const [rows, total] = await qb.orderBy('u.createdAt', 'DESC').skip(query.offset).take(query.pageSize).getManyAndCount();
    return { items: rows.map(toUserDto), page: query.page, pageSize: query.pageSize, total };
  }

  async getCustomer(id: string): Promise<UserDto> {
    const user = await this.users.findOneBy({ id, role: Role.CUSTOMER });
    if (!user) throw notFound();
    return toUserDto(user);
  }

  async setStatus(id: string, status: UserStatus): Promise<UserDto> {
    const user = await this.users.findOneBy({ id });
    if (!user) throw notFound();
    if (user.role !== Role.CUSTOMER) {
      throw new ApiError(HttpStatus.FORBIDDEN, {
        code: ErrorCode.FORBIDDEN,
        message: 'Only customer accounts can have status changed',
      });
    }
    if (user.status === status) return toUserDto(user);
    await this.users.update(id, { status });
    return toUserDto(await this.reload(id));
  }

  async updatePhone(id: string, phone: string): Promise<UserDto> {
    await this.users.update(id, { phone });
    return toUserDto(await this.reload(id));
  }

  private async reload(id: string): Promise<User> {
    const user = await this.users.findOneBy({ id });
    if (!user) throw notFound();
    return user;
  }
}

function notFound(): ApiError {
  return new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'User not found' });
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
