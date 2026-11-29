import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitTransaction1795737600000 implements MigrationInterface {
  name = 'InitTransaction1795737600000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TYPE txn_kind AS ENUM ('TRANSFER', 'BILL_PAYMENT')`);
    await runner.query(`CREATE TYPE txn_status AS ENUM ('PENDING', 'FUNDS_HELD', 'PAYMENT_CONFIRMED', 'COMPENSATING', 'COMPLETED', 'FAILED')`);
    await runner.query(`CREATE TYPE txn_failure_reason AS ENUM ('INSUFFICIENT_FUNDS', 'ACCOUNT_NOT_FOUND', 'ACCOUNT_FROZEN',
      'ACCOUNT_CLOSED', 'SAME_ACCOUNT', 'AMOUNT_MISMATCH', 'BILL_NOT_FOUND', 'BILL_ALREADY_PAID', 'PAYMENT_DECLINED',
      'PAYMENT_UNAVAILABLE', 'TIMEOUT_CANCELLED')`);
    await runner.query(`
      CREATE TABLE transactions (
        id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id             uuid NOT NULL,
        idempotency_key     varchar(64) NOT NULL,
        request_hash        char(64) NOT NULL,
        kind                txn_kind NOT NULL,
        status              txn_status NOT NULL DEFAULT 'PENDING',
        failure_reason      txn_failure_reason,
        amount              bigint NOT NULL,
        from_account_id     uuid NOT NULL,
        from_account_number char(10),
        to_account_number   char(10),
        to_account_id       uuid,
        to_user_id          uuid,
        to_masked_name      varchar(100),
        biller_code         varchar(10),
        bill_code           varchar(20),
        description         varchar(140),
        created_at          timestamptz NOT NULL DEFAULT now(),
        updated_at          timestamptz NOT NULL DEFAULT now(),
        completed_at        timestamptz,
        CONSTRAINT uq_transactions_idem UNIQUE (user_id, idempotency_key),
        CONSTRAINT ck_transactions_amount CHECK (amount BETWEEN 1000 AND 50000000),
        CONSTRAINT ck_transactions_kind CHECK (
          (kind = 'TRANSFER' AND to_account_number IS NOT NULL AND biller_code IS NULL) OR
          (kind = 'BILL_PAYMENT' AND biller_code IS NOT NULL AND bill_code IS NOT NULL AND to_account_number IS NULL)),
        CONSTRAINT ck_transactions_failure CHECK ((status = 'FAILED') = (failure_reason IS NOT NULL))
      )`);
    await runner.query(`CREATE INDEX ix_transactions_user_time ON transactions (user_id, created_at DESC)`);
    await runner.query(`CREATE INDEX ix_transactions_created ON transactions (created_at DESC)`);
    await runner.query(`CREATE INDEX ix_transactions_unfinished ON transactions (updated_at)
                        WHERE status NOT IN ('COMPLETED', 'FAILED')`);
    await runner.query(`
      CREATE TABLE transaction_status_history (
        id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        transaction_id uuid NOT NULL REFERENCES transactions (id),
        from_status    txn_status,
        to_status      txn_status NOT NULL,
        actor          varchar(20) NOT NULL,
        note           varchar(200),
        created_at     timestamptz NOT NULL DEFAULT now()
      )`);
    await runner.query(`CREATE INDEX ix_txn_history_txn ON transaction_status_history (transaction_id, id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE transaction_status_history`);
    await runner.query(`DROP TABLE transactions`);
    await runner.query(`DROP TYPE txn_failure_reason`);
    await runner.query(`DROP TYPE txn_status`);
    await runner.query(`DROP TYPE txn_kind`);
  }
}
