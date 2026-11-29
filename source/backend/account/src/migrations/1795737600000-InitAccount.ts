import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitAccount1795737600000 implements MigrationInterface {
  name = 'InitAccount1795737600000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TYPE account_status AS ENUM ('ACTIVE', 'FROZEN', 'CLOSED')`);
    await runner.query(`CREATE TYPE hold_status AS ENUM ('ACTIVE', 'CAPTURED', 'RELEASED')`);
    await runner.query(`CREATE TYPE entry_type AS ENUM ('DEBIT', 'CREDIT', 'DEPOSIT', 'WITHDRAWAL')`);
    await runner.query(`CREATE TYPE cash_operation_type AS ENUM ('DEPOSIT', 'WITHDRAWAL')`);
    await runner.query(`CREATE SEQUENCE account_number_seq START WITH 1000000001 MAXVALUE 9999999999`);
    await runner.query(`
      CREATE TABLE accounts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        account_number char(10) NOT NULL DEFAULT nextval('account_number_seq')::text,
        owner_id uuid NOT NULL,
        owner_name varchar(100) NOT NULL,
        status account_status NOT NULL DEFAULT 'ACTIVE',
        balance bigint NOT NULL DEFAULT 0,
        available_balance bigint NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        closed_at timestamptz,
        CONSTRAINT uq_accounts_number UNIQUE (account_number),
        CONSTRAINT ck_accounts_balance CHECK (balance >= 0),
        CONSTRAINT ck_accounts_available CHECK (available_balance >= 0 AND available_balance <= balance),
        CONSTRAINT ck_accounts_closed CHECK (status <> 'CLOSED' OR (balance = 0 AND closed_at IS NOT NULL))
      )`);
    await runner.query(`ALTER SEQUENCE account_number_seq OWNED BY accounts.account_number`);
    await runner.query(`CREATE INDEX ix_accounts_owner ON accounts (owner_id)`);
    await runner.query(`
      CREATE TABLE holds (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        transaction_id uuid NOT NULL,
        account_id uuid REFERENCES accounts (id),
        amount bigint NOT NULL,
        status hold_status NOT NULL DEFAULT 'ACTIVE',
        description varchar(140),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_holds_transaction UNIQUE (transaction_id),
        CONSTRAINT ck_holds_shape CHECK (
          (account_id IS NOT NULL AND amount > 0)
          OR (account_id IS NULL AND amount = 0 AND status = 'RELEASED'))
      )`);
    await runner.query(`CREATE INDEX ix_holds_account_active ON holds (account_id) WHERE status = 'ACTIVE'`);
    await runner.query(`
      CREATE TABLE entries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        account_id uuid NOT NULL REFERENCES accounts (id),
        type entry_type NOT NULL,
        amount bigint NOT NULL,
        balance_after bigint NOT NULL,
        reference_id uuid NOT NULL,
        description varchar(140),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_entries_ref UNIQUE (reference_id, account_id, type),
        CONSTRAINT ck_entries_amount CHECK (amount > 0 AND balance_after >= 0)
      )`);
    await runner.query(`CREATE INDEX ix_entries_account_time ON entries (account_id, created_at DESC)`);
    await runner.query(`
      CREATE TABLE cash_operations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        staff_id uuid NOT NULL,
        idempotency_key varchar(64) NOT NULL,
        request_hash char(64) NOT NULL,
        type cash_operation_type NOT NULL,
        account_id uuid NOT NULL REFERENCES accounts (id),
        amount bigint NOT NULL CHECK (amount > 0),
        note varchar(140),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_cash_ops_idem UNIQUE (staff_id, idempotency_key)
      )`);
    await runner.query(`CREATE INDEX ix_cash_ops_account ON cash_operations (account_id, created_at DESC)`);
    await runner.query(`
      CREATE TABLE beneficiaries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        account_id uuid NOT NULL REFERENCES accounts (id),
        account_number char(10) NOT NULL,
        nickname varchar(50) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_beneficiaries_user_number UNIQUE (user_id, account_number)
      )`);
    await runner.query(`CREATE INDEX ix_beneficiaries_user ON beneficiaries (user_id, created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE beneficiaries`);
    await runner.query(`DROP TABLE cash_operations`);
    await runner.query(`DROP TABLE entries`);
    await runner.query(`DROP TABLE holds`);
    await runner.query(`DROP TABLE accounts`);
    await runner.query(`DROP TYPE cash_operation_type`);
    await runner.query(`DROP TYPE entry_type`);
    await runner.query(`DROP TYPE hold_status`);
    await runner.query(`DROP TYPE account_status`);
  }
}
