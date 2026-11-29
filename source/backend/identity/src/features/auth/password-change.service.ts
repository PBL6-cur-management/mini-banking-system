import { HttpStatus, Injectable } from '@nestjs/common';
import { compare, hash } from 'bcryptjs';
import { DataSource, EntityManager } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { User } from '../../domain/user.entity';
import { BCRYPT_COST, PWD_CHANGE_LOCK_MS, PWD_CHANGE_MAX_FAILURES, PWD_CHANGE_WINDOW_MS } from './auth.constants';
import type { ChangePasswordRequest } from './dto/change-password.request';
import type { TokenPairDto } from './dto/token-pair.dto';
import { TokenService } from './token.service';

type Outcome =
  | { kind: 'locked' }
  | { kind: 'wrong' }
  | { kind: 'missing' }
  | { kind: 'changed'; pair: TokenPairDto };

@Injectable()
export class PasswordChangeService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly tokens: TokenService,
  ) {}

  async change(userId: string, req: ChangePasswordRequest): Promise<TokenPairDto> {
    if (req.newPassword === req.currentPassword) {
      throw new ApiError(HttpStatus.BAD_REQUEST, {
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Invalid request',
        details: [{ field: 'newPassword', message: 'newPassword must differ from currentPassword' }],
      });
    }
    // Errors are thrown after commit, so a failed attempt still persists its counter.
    const outcome = await this.dataSource.transaction((m) => this.attempt(m, userId, req));
    switch (outcome.kind) {
      case 'changed':
        return outcome.pair;
      case 'locked':
        throw new ApiError(HttpStatus.TOO_MANY_REQUESTS, { code: ErrorCode.RATE_LIMITED, message: 'Password change locked' });
      case 'wrong':
        throw new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, { code: ErrorCode.INVALID_PASSWORD, message: 'Current password is incorrect' });
      case 'missing':
        throw new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'User not found' });
    }
  }

  private async attempt(m: EntityManager, userId: string, req: ChangePasswordRequest): Promise<Outcome> {
    const user = await m.findOne(User, { where: { id: userId }, lock: { mode: 'pessimistic_write' } });
    if (!user) return { kind: 'missing' };
    const now = Date.now();
    if (user.pwdChangeLockedUntil && user.pwdChangeLockedUntil.getTime() > now) return { kind: 'locked' };

    if (!(await compare(req.currentPassword, user.passwordHash))) {
      const windowOpen =
        user.pwdChangeFirstFailedAt !== null && now - user.pwdChangeFirstFailedAt.getTime() <= PWD_CHANGE_WINDOW_MS;
      const failures = windowOpen ? user.pwdChangeFailures + 1 : 1;
      await m.update(User, user.id, {
        pwdChangeFailures: failures,
        pwdChangeFirstFailedAt: windowOpen ? user.pwdChangeFirstFailedAt : new Date(now),
        pwdChangeLockedUntil: failures >= PWD_CHANGE_MAX_FAILURES ? new Date(now + PWD_CHANGE_LOCK_MS) : null,
      });
      return { kind: 'wrong' };
    }

    await m.update(User, user.id, {
      passwordHash: await hash(req.newPassword, BCRYPT_COST),
      pwdChangeFailures: 0,
      pwdChangeFirstFailedAt: null,
      pwdChangeLockedUntil: null,
    });
    await this.tokens.revokeAll(user.id, m);
    return { kind: 'changed', pair: await this.tokens.issuePair(user, m) };
  }
}
