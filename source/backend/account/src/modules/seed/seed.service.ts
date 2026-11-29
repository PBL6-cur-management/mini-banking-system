import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { queryRows } from '../../common/sql';
import { CashService } from '../../features/cash/cash.service';
import { SEED_ACCOUNTS, SEED_KEY_PREFIX, SEED_NOTE, SEED_STAFF_ID } from './seed-data';

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  constructor(private readonly dataSource: DataSource, private readonly cash: CashService) {}

  async onApplicationBootstrap(): Promise<void> {
    const [{ count }] = await queryRows<{ count: number }>(this.dataSource.manager, 'SELECT count(*) AS count FROM accounts', []);
    if (count > 0) return;
    await this.dataSource.transaction(async (manager) => {
      for (const account of SEED_ACCOUNTS) {
        await manager.query('INSERT INTO accounts (owner_id, owner_name, account_number) VALUES ($1, $2, $3)',
          [account.ownerId, account.ownerName, account.number]);
      }
      await manager.query(`SELECT setval('account_number_seq', $1)`, [Number(SEED_ACCOUNTS[SEED_ACCOUNTS.length - 1].number)]);
    });
    for (const account of SEED_ACCOUNTS) {
      await this.cash.deposit(SEED_STAFF_ID, `${SEED_KEY_PREFIX}${account.number}`,
        { accountNumber: account.number, amount: account.opening, note: SEED_NOTE }, null);
    }
  }
}
