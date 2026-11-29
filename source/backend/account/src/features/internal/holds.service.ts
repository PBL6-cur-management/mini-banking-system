import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { queryRows } from '../../common/sql';
import { HoldStatus } from '../../domain/enums/hold-status.enum';
import { accountNotFound } from '../accounts/account-errors';
import { explainDebitFailure } from '../accounts/account-failure';
import { ACCOUNT_COLUMNS, AccountRow } from '../accounts/account.mapper';
import { CreateHoldRequest } from './dto/create-hold.request';
import { HOLD_SELECT, HoldDto, HoldRow, toHoldDto } from './hold.mapper';

@Injectable()
export class HoldsService {
  constructor(private readonly dataSource: DataSource) {}

  async create(request: CreateHoldRequest): Promise<{ hold: HoldDto; created: boolean }> {
    return this.dataSource.transaction(async (manager) => {
      const [inserted] = await queryRows<{ id: string }>(manager,
        `INSERT INTO holds (transaction_id, account_id, amount, description)
          SELECT $1, id, $3, $4 FROM accounts WHERE id = $2 AND owner_id = $5
          ON CONFLICT (transaction_id) DO NOTHING RETURNING id`,
        [request.transactionId, request.accountId, request.amount, request.description, request.ownerId]);
      if (!inserted) {
        const existing = await this.find(manager, request.transactionId);
        if (existing) return { hold: existing, created: false };
        throw accountNotFound();
      }
      const [debited] = await queryRows<{ id: string }>(manager,
        `UPDATE accounts SET available_balance = available_balance - $3, updated_at = now()
          WHERE id = $1 AND owner_id = $2 AND status = 'ACTIVE' AND available_balance >= $3 RETURNING id`,
        [request.accountId, request.ownerId, request.amount]);
      if (!debited) {
        const [row] = await queryRows<AccountRow>(manager, `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1`, [request.accountId]);
        throw explainDebitFailure(row, request.amount);
      }
      return { hold: (await this.find(manager, request.transactionId))!, created: true };
    });
  }

  async capture(transactionId: string): Promise<HoldDto> {
    return this.dataSource.transaction(async (manager) => {
      const [hold] = await queryRows<{ account_id: string; amount: number; description: string | null }>(manager,
        `UPDATE holds SET status = 'CAPTURED', updated_at = now()
          WHERE transaction_id = $1 AND status = 'ACTIVE' RETURNING account_id, amount, description`, [transactionId]);
      if (!hold) return this.explainNotActive(manager, transactionId, HoldStatus.CAPTURED);
      const [account] = await queryRows<{ balance: number }>(manager,
        `UPDATE accounts SET balance = balance - $2, updated_at = now() WHERE id = $1 RETURNING balance`, [hold.account_id, hold.amount]);
      await manager.query(`INSERT INTO entries (account_id, type, amount, balance_after, reference_id, description)
        VALUES ($1, 'DEBIT', $2, $3, $4, $5)`, [hold.account_id, hold.amount, account.balance, transactionId, hold.description]);
      return (await this.find(manager, transactionId))!;
    });
  }

  async release(transactionId: string): Promise<HoldDto> {
    return this.dataSource.transaction(async (manager) => {
      const [hold] = await queryRows<{ account_id: string; amount: number }>(manager,
        `UPDATE holds SET status = 'RELEASED', updated_at = now()
          WHERE transaction_id = $1 AND status = 'ACTIVE' RETURNING account_id, amount`, [transactionId]);
      if (hold) {
        await manager.query(`UPDATE accounts SET available_balance = available_balance + $2, updated_at = now() WHERE id = $1`,
          [hold.account_id, hold.amount]);
        return (await this.find(manager, transactionId))!;
      }
      await manager.query(`INSERT INTO holds (transaction_id, account_id, amount, status) VALUES ($1, NULL, 0, 'RELEASED')
        ON CONFLICT (transaction_id) DO NOTHING`, [transactionId]);
      return this.explainNotActive(manager, transactionId, HoldStatus.RELEASED);
    });
  }

  private async find(manager: EntityManager, transactionId: string): Promise<HoldDto | null> {
    const [row] = await queryRows<HoldRow>(manager, `${HOLD_SELECT} WHERE h.transaction_id = $1`, [transactionId]);
    return row ? toHoldDto(row) : null;
  }

  private async explainNotActive(manager: EntityManager, transactionId: string, target: HoldStatus): Promise<HoldDto> {
    const existing = await this.find(manager, transactionId);
    if (!existing) throw new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'Hold not found' });
    if (existing.status === target) return existing;
    throw new ApiError(HttpStatus.CONFLICT, { code: ErrorCode.HOLD_NOT_ACTIVE, message: `Hold is ${existing.status}` });
  }
}
