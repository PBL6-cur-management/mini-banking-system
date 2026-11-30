import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { compare, hash, hashSync } from 'bcryptjs';
import { Repository } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { isUniqueViolation } from '../../common/pg-error';
import { UserStatus } from '../../domain/enums/user-status.enum';
import { User } from '../../domain/user.entity';
import type { UserDto } from '../users/dto/user.dto';
import { toUserDto } from '../users/user.mapper';
import { BCRYPT_COST } from './auth.constants';
import type { LoginRequest } from './dto/login.request';
import type { RefreshRequest } from './dto/refresh.request';
import type { RegisterRequest } from './dto/register.request';
import type { TokenPairDto } from './dto/token-pair.dto';
import { TokenService } from './token.service';

const EMAIL_UNIQUE_CONSTRAINT = 'uq_users_email';
const DUMMY_HASH = hashSync('timing-equaliser', BCRYPT_COST);

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly tokens: TokenService,
  ) {}

  async register(req: RegisterRequest): Promise<UserDto> {
    const passwordHash = await hash(req.password, BCRYPT_COST);

    try {
      const user = await this.users.save(
        this.users.create({
          email: req.email,
          passwordHash,
          fullName: req.fullName,
          phone: req.phone,
        }),
      );
      return toUserDto(user);
    } catch (error) {
      this.throwRegistrationError(error);
    }
  }

  async login(req: LoginRequest): Promise<TokenPairDto> {
    const user = await this.users.findOneBy({ email: req.email });
    const passwordOk = await compare(req.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk) this.throwInvalidCredentials();

    return this.issueActiveSession(user);
  }

  async refresh(req: RefreshRequest): Promise<TokenPairDto> {
    const userId = await this.tokens.consume(req.refreshToken);
    const user = userId ? await this.users.findOneBy({ id: userId }) : null;
    if (!user) this.throwSessionExpired();

    return this.issueActiveSession(user);
  }

  logout(userId: string, req: RefreshRequest): Promise<void> {
    return this.tokens.revoke(userId, req.refreshToken);
  }

  async me(userId: string): Promise<UserDto> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) this.throwUserNotFound();

    return toUserDto(user);
  }

  private async issueActiveSession(user: User): Promise<TokenPairDto> {
    this.throwIfDisabled(user);
    return this.tokens.issuePair(user);
  }

  private throwIfDisabled(user: User): void {
    if (user.status === UserStatus.DISABLED) {
      throw new ApiError(HttpStatus.FORBIDDEN, {
        code: ErrorCode.USER_DISABLED,
        message: 'User is disabled',
      });
    }
  }

  private throwInvalidCredentials(): never {
    throw new ApiError(HttpStatus.UNAUTHORIZED, {
      code: ErrorCode.UNAUTHORIZED,
      message: 'Invalid email or password',
    });
  }

  private throwSessionExpired(): never {
    throw new ApiError(HttpStatus.UNAUTHORIZED, {
      code: ErrorCode.SESSION_EXPIRED,
      message: 'Session expired',
    });
  }

  private throwUserNotFound(): never {
    throw new ApiError(HttpStatus.NOT_FOUND, {
      code: ErrorCode.NOT_FOUND,
      message: 'User not found',
    });
  }

  private throwRegistrationError(error: unknown): never {
    if (isUniqueViolation(error, EMAIL_UNIQUE_CONSTRAINT)) {
      throw new ApiError(HttpStatus.CONFLICT, {
        code: ErrorCode.ALREADY_EXISTS,
        message: 'Email already registered',
      });
    }
    throw error;
  }
}
