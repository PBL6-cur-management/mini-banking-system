import type { MigrationInterface, QueryRunner } from 'typeorm';

// now() is the transaction's start time. Concurrent postings queue on the account row lock, so start
// order differs from apply order and the statement's running balance read out of sequence.
// clock_timestamp() is taken at insert, after the lock is held.
export class EntriesApplyTime1795910400000 implements MigrationInterface {
  name = 'EntriesApplyTime1795910400000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE entries ALTER COLUMN created_at SET DEFAULT clock_timestamp()`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE entries ALTER COLUMN created_at SET DEFAULT now()`);
  }
}
