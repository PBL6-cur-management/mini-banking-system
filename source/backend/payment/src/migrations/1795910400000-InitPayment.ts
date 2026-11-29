import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitPayment1795910400000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TYPE biller_category AS ENUM ('ELECTRICITY', 'WATER', 'INTERNET');
      CREATE TYPE bill_status AS ENUM ('UNPAID', 'PAID');
      CREATE TYPE payment_status AS ENUM ('SUCCEEDED', 'DECLINED', 'CANCELLED');
      CREATE TABLE billers (
        code varchar(10) PRIMARY KEY, name varchar(100) NOT NULL, category biller_category NOT NULL
      );
      CREATE TABLE bills (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        biller_code varchar(10) NOT NULL REFERENCES billers(code),
        bill_code varchar(20) NOT NULL,
        customer_code varchar(20) NOT NULL,
        customer_name varchar(100) NOT NULL,
        period char(7) NOT NULL,
        amount bigint NOT NULL CHECK (amount > 0),
        status bill_status NOT NULL DEFAULT 'UNPAID',
        paid_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_bills_code UNIQUE (biller_code, bill_code),
        CONSTRAINT ck_bills_paid CHECK ((status = 'PAID') = (paid_at IS NOT NULL))
      );
      CREATE INDEX ix_bills_customer ON bills(biller_code, customer_code, period DESC);
      CREATE TABLE payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        transaction_id uuid NOT NULL,
        bill_id uuid REFERENCES bills(id),
        amount bigint CHECK (amount > 0),
        status payment_status NOT NULL,
        decline_reason varchar(30),
        provider_ref varchar(40),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_payments_transaction UNIQUE (transaction_id),
        CONSTRAINT ck_payments_result CHECK (
          (status = 'CANCELLED' AND bill_id IS NULL AND amount IS NULL AND decline_reason IS NULL AND provider_ref IS NULL) OR
          (status = 'SUCCEEDED' AND bill_id IS NOT NULL AND amount IS NOT NULL AND decline_reason IS NULL AND provider_ref IS NOT NULL) OR
          (status = 'DECLINED' AND amount IS NOT NULL AND provider_ref IS NULL AND decline_reason IS NOT NULL AND
            decline_reason IN ('PAYMENT_DECLINED', 'BILL_ALREADY_PAID', 'BILL_NOT_FOUND', 'AMOUNT_MISMATCH'))
        )
      );
      CREATE INDEX ix_payments_bill ON payments(bill_id);
      CREATE TABLE saved_bills (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        biller_code varchar(10) NOT NULL REFERENCES billers(code),
        customer_code varchar(20) NOT NULL,
        nickname varchar(50) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_saved_bills UNIQUE (user_id, biller_code, customer_code)
      );
      CREATE INDEX ix_saved_bills_user ON saved_bills(user_id, created_at);
      INSERT INTO billers(code, name, category) VALUES
        ('EVN', 'Điện lực', 'ELECTRICITY'), ('WATER', 'Cấp nước', 'WATER'), ('VNPT', 'Internet', 'INTERNET');
      INSERT INTO bills(biller_code, bill_code, customer_code, customer_name, period, amount, status, paid_at) VALUES
        ('EVN', 'EVN2610001', 'PE0100123', 'Nguyễn Văn An', '2026-10', 412000, 'PAID', '2026-10-20T03:00:00Z'),
        ('EVN', 'EVN2611001', 'PE0100123', 'Nguyễn Văn An', '2026-11', 450000, 'UNPAID', NULL),
        ('EVN', 'EVN2611901', 'FAIL001', 'Khách hàng thử lỗi', '2026-11', 300000, 'UNPAID', NULL),
        ('EVN', 'EVN2611902', 'SLOW001', 'Khách hàng thử chậm', '2026-11', 250000, 'UNPAID', NULL),
        ('WATER', 'WAT2611001', 'NC0200456', 'Nguyễn Văn An', '2026-11', 120000, 'UNPAID', NULL),
        ('VNPT', 'VNP2611001', 'VN0300789', 'Trần Thị Bình', '2026-11', 220000, 'UNPAID', NULL);
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE saved_bills, payments, bills, billers;
      DROP TYPE payment_status, bill_status, biller_category;`);
  }
}
