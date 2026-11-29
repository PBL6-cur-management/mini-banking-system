import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitIdentity1795737600000 implements MigrationInterface {
  name = 'InitIdentity1795737600000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TYPE user_role AS ENUM ('CUSTOMER', 'STAFF')`);
    await q.query(`CREATE TYPE user_status AS ENUM ('ACTIVE', 'DISABLED')`);
    await q.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(255) NOT NULL,
        password_hash varchar(60) NOT NULL,
        full_name varchar(100) NOT NULL,
        phone varchar(10) NOT NULL,
        role user_role NOT NULL DEFAULT 'CUSTOMER',
        status user_status NOT NULL DEFAULT 'ACTIVE',
        pwd_change_failures smallint NOT NULL DEFAULT 0,
        pwd_change_first_failed_at timestamptz,
        pwd_change_locked_until timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_users_email UNIQUE (email)
      )`);
    await q.query(`CREATE INDEX ix_users_phone ON users (phone)`);
    await q.query(`
      CREATE TABLE refresh_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        token_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash),
        CONSTRAINT fk_refresh_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
      )`);
    await q.query(`CREATE INDEX ix_refresh_tokens_user ON refresh_tokens (user_id) WHERE revoked_at IS NULL`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE refresh_tokens`);
    await q.query(`DROP TABLE users`);
    await q.query(`DROP TYPE user_status`);
    await q.query(`DROP TYPE user_role`);
  }
}
