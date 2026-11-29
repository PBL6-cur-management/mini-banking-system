import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportProjection1730000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TYPE activity_kind AS ENUM ('TRANSFER','BILL_PAYMENT','DEPOSIT','WITHDRAWAL');
      CREATE TYPE activity_status AS ENUM ('COMPLETED','FAILED');
      CREATE TYPE summary_state AS ENUM ('STALE','FRESH');
      CREATE TABLE activity_records (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        event_id uuid NOT NULL UNIQUE,
        kind activity_kind NOT NULL, status activity_status NOT NULL,
        amount bigint NOT NULL CHECK(amount > 0), user_id uuid NOT NULL,
        account_id uuid NOT NULL, account_number varchar(10),
        counterparty_user_id uuid, counterparty_account_id uuid, counterparty_account_number varchar(10),
        biller_code varchar(10), bill_code varchar(20), failure_reason varchar(30),
        transaction_id uuid, cash_operation_id uuid,
        occurred_at timestamptz NOT NULL, local_date date NOT NULL,
        recorded_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX uq_activity_transaction ON activity_records(transaction_id,kind,status) WHERE transaction_id IS NOT NULL;
      CREATE UNIQUE INDEX uq_activity_cash ON activity_records(cash_operation_id,kind,status) WHERE cash_operation_id IS NOT NULL;
      CREATE INDEX ix_activity_user_date ON activity_records(user_id,local_date);
      CREATE INDEX ix_activity_cp_user_date ON activity_records(counterparty_user_id,local_date) WHERE counterparty_user_id IS NOT NULL;
      CREATE INDEX ix_activity_account_date ON activity_records(account_id,local_date);
      CREATE INDEX ix_activity_cp_account_date ON activity_records(counterparty_account_id,local_date) WHERE counterparty_account_id IS NOT NULL;
      CREATE INDEX ix_activity_date_kind ON activity_records(local_date,kind);
      CREATE INDEX ix_activity_occurred ON activity_records(occurred_at);
      CREATE TABLE summary_days(local_date date PRIMARY KEY,state summary_state NOT NULL DEFAULT 'STALE',computed_at timestamptz);
      CREATE TABLE daily_summaries(
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        local_date date NOT NULL REFERENCES summary_days(local_date),
        kind activity_kind NOT NULL,status activity_status NOT NULL,
        failure_reason varchar(30),biller_code varchar(10),tx_count int NOT NULL,total_amount bigint NOT NULL,
        UNIQUE NULLS NOT DISTINCT(local_date,kind,status,failure_reason,biller_code)
      );
    `);
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query(
      'DROP TABLE daily_summaries,summary_days,activity_records; DROP TYPE summary_state,activity_status,activity_kind;',
    );
  }
}
