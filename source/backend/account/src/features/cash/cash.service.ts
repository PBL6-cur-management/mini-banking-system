import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { canonicalJson, sha256Hex } from '../../common/hash';
import { queryRows } from '../../common/sql';
import { CashOperationType } from '../../domain/enums/cash-operation-type.enum';
import { EventPublisher } from '../../modules/messaging/event-publisher';
import { accountNotFound } from '../accounts/account-errors';
import { explainDebitFailure } from '../accounts/account-failure';
import { ACCOUNT_COLUMNS, AccountRow } from '../accounts/account.mapper';
import { CASH_SELECT, CashOperationDto, CashRow, toCashOperationDto } from './cash.mapper';
import { CashOperationRequest } from './dto/cash-operation.request';

export interface CashResult { dto: CashOperationDto; replayed: boolean }
const UPDATE_BY_TYPE: Record<CashOperationType, string> = {
  DEPOSIT: `UPDATE accounts SET balance = balance + $2, available_balance = available_balance + $2, updated_at = now()
    WHERE id = $1 AND status = 'ACTIVE' RETURNING balance`,
  WITHDRAWAL: `UPDATE accounts SET balance = balance - $2, available_balance = available_balance - $2, updated_at = now()
    WHERE id = $1 AND status = 'ACTIVE' AND available_balance >= $2 RETURNING balance`,
};

@Injectable()
export class CashService {
  constructor(private readonly dataSource: DataSource, private readonly events: EventPublisher) {}

  deposit(staffId: string, key: string, body: CashOperationRequest, requestId: string | null) {
    return this.execute(CashOperationType.DEPOSIT, staffId, key, body, requestId);
  }
  withdraw(staffId: string, key: string, body: CashOperationRequest, requestId: string | null) {
    return this.execute(CashOperationType.WITHDRAWAL, staffId, key, body, requestId);
  }

  private async execute(type: CashOperationType, staffId: string, key: string, body: CashOperationRequest, requestId: string | null): Promise<CashResult> {
    const requestHash = sha256Hex(canonicalJson({ type, ...body }));
    const outcome = await this.dataSource.transaction(async (manager) => {
      const [account] = await queryRows<AccountRow>(manager,
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE account_number = $1`, [body.accountNumber]);
      if (!account) throw accountNotFound();
      const [operation] = await queryRows<{ id: string }>(manager,
        `INSERT INTO cash_operations (staff_id, idempotency_key, request_hash, type, account_id, amount, note)
          VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (staff_id, idempotency_key) DO NOTHING RETURNING id`,
        [staffId, key, requestHash, type, account.id, body.amount, body.note ?? null]);
      if (!operation) return { kind: 'replay' as const };
      const [updated] = await queryRows<{ balance: number }>(manager, UPDATE_BY_TYPE[type], [account.id, body.amount]);
      if (!updated) {
        // The conditional UPDATE may have waited for a hold, withdrawal or
        // freeze. Explain the failure from the committed state, not the
        // snapshot read before that concurrent operation.
        const [current] = await queryRows<AccountRow>(manager,
          `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1`, [account.id]);
        throw explainDebitFailure(current, type === CashOperationType.DEPOSIT ? 0 : body.amount);
      }
      await manager.query(`INSERT INTO entries (account_id, type, amount, balance_after, reference_id) VALUES ($1, $2, $3, $4, $5)`,
        [account.id, type, body.amount, updated.balance, operation.id]);
      return { kind: 'created' as const, opId: operation.id, account };
    });
    if (outcome.kind === 'replay') return { dto: await this.loadForReplay(staffId, key, requestHash), replayed: true };
    const dto = await this.load(outcome.opId);
    await this.events.publishCash(type, dto, outcome.account.owner_id, requestId, new Date(dto.createdAt));
    return { dto, replayed: false };
  }

  private async load(id: string): Promise<CashOperationDto> {
    const [row] = await queryRows<CashRow>(this.dataSource.manager, `${CASH_SELECT} WHERE c.id = $1`, [id]);
    return toCashOperationDto(row);
  }
  private async loadForReplay(staffId: string, key: string, requestHash: string): Promise<CashOperationDto> {
    const [row] = await queryRows<CashRow>(this.dataSource.manager,
      `${CASH_SELECT} WHERE c.staff_id = $1 AND c.idempotency_key = $2`, [staffId, key]);
    if (row.request_hash !== requestHash) {
      throw new ApiError(HttpStatus.CONFLICT, { code: ErrorCode.IDEMPOTENCY_CONFLICT, message: 'Idempotency-Key reused with a different request' });
    }
    return toCashOperationDto(row);
  }
}
