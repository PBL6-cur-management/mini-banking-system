import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource, EntityManager } from 'typeorm';
import type { Role } from '../../common/auth/user-context';
import { sha256Hex } from '../../common/hash';
import { queryRows } from '../../common/sql';
import { RefreshToken } from '../../domain/refresh-token.entity';
import type { User } from '../../domain/user.entity';
import { toUserDto } from '../users/user.mapper';
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_BYTES, REFRESH_TOKEN_TTL_MS } from './auth.constants';
import type { TokenPairDto } from './dto/token-pair.dto';

interface AccessClaims {
  sub: string;
  role: Role;
  name: string;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly dataSource: DataSource,
  ) {}

  async issuePair(user: User, manager: EntityManager = this.dataSource.manager): Promise<TokenPairDto> {
    const claims: AccessClaims = { sub: user.id, role: user.role, name: user.fullName };
    const accessToken = await this.jwt.signAsync(claims);
    const refreshToken = randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
    await manager.insert(RefreshToken, {
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return { accessToken, refreshToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, user: toUserDto(user) };
  }

  /** Returns the owner's id, or null when the token is unknown, revoked or expired. */
  async consume(refreshToken: string): Promise<string | null> {
    const rows = await queryRows<{ user_id: string }>(
      this.dataSource.manager,
      `UPDATE refresh_tokens SET revoked_at = now()
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
       RETURNING user_id`,
      [sha256Hex(refreshToken)],
    );
    return rows[0]?.user_id ?? null;
  }

  async revoke(userId: string, refreshToken: string): Promise<void> {
    await this.dataSource.query(
      `UPDATE refresh_tokens SET revoked_at = now()
       WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL`,
      [sha256Hex(refreshToken), userId],
    );
  }

  async revokeAll(userId: string, manager: EntityManager): Promise<void> {
    await manager.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [userId]);
  }
}
