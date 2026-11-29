import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ErrorCode } from '../../common/error-codes';
import { maskName } from '../../common/mask-name';
import { isUniqueViolation } from '../../common/pg-error';
import { queryRows } from '../../common/sql';
import { accountNotFound, unprocessable } from '../accounts/account-errors';
import { assertCanCredit, assertCanDebit } from '../accounts/account-failure';
import { ACCOUNT_COLUMNS, AccountRow } from '../accounts/account.mapper';
import { InternalTransferRequest } from './dto/internal-transfer.request';

export interface InternalTransferResult {
  transactionId: string; fromAccountNumber: string; toAccountId: string; toAccountNumber: string; toOwnerId: string; toMaskedName: string;
}
interface TransferReplayRow {
  from_number: string; to_id: string; to_number: string; to_owner: string; to_name: string;
}
const ENTRY_REFERENCE_CONSTRAINT = 'uq_entries_ref';

@Injectable()
export class TransfersService {
  constructor(private readonly dataSource: DataSource) {}

  async transfer(request: InternalTransferRequest): Promise<InternalTransferResult> {
    const previous = await this.findCompleted(this.dataSource.manager, request.transactionId);
    if (previous) return previous;
    try { return await this.dataSource.transaction((manager) => this.execute(manager, request)); }
    catch (error) {
      if (isUniqueViolation(error, ENTRY_REFERENCE_CONSTRAINT)) {
        const completed = await this.findCompleted(this.dataSource.manager, request.transactionId);
        if (completed) return completed;
      }
      throw error;
    }
  }

  private async execute(manager: EntityManager, request: InternalTransferRequest): Promise<InternalTransferResult> {
    const [from] = await queryRows<AccountRow>(manager,
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1 AND owner_id = $2`, [request.fromAccountId, request.ownerId]);
    const [to] = await queryRows<AccountRow>(manager,
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE account_number = $1`, [request.toAccountNumber]);
    if (!from || !to) throw accountNotFound();
    if (from.id === to.id) throw unprocessable(ErrorCode.SAME_ACCOUNT, 'Source and destination are the same account');
    const locked = await queryRows<AccountRow>(manager,
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id IN ($1, $2) ORDER BY id FOR UPDATE`, [from.id, to.id]);
    // A duplicate caller can have missed the precheck while the first caller
    // still held these locks. Re-read after waiting, before checking balances
    // or account status changed by the original transfer.
    const completed = await this.findCompleted(manager, request.transactionId);
    if (completed) return completed;
    const source = locked.find((account) => account.id === from.id)!;
    const destination = locked.find((account) => account.id === to.id)!;
    assertCanDebit(source, request.amount);
    assertCanCredit(destination);
    const [sourceUpdated] = await queryRows<{ balance: number }>(manager,
      `UPDATE accounts SET balance = balance - $2, available_balance = available_balance - $2, updated_at = now()
        WHERE id = $1 RETURNING balance`, [source.id, request.amount]);
    const [destinationUpdated] = await queryRows<{ balance: number }>(manager,
      `UPDATE accounts SET balance = balance + $2, available_balance = available_balance + $2, updated_at = now()
        WHERE id = $1 RETURNING balance`, [destination.id, request.amount]);
    await manager.query(`INSERT INTO entries (account_id, type, amount, balance_after, reference_id, description)
      VALUES ($1, 'DEBIT', $3, $4, $6, $7), ($2, 'CREDIT', $3, $5, $6, $7)`,
      [source.id, destination.id, request.amount, sourceUpdated.balance, destinationUpdated.balance, request.transactionId, request.description ?? null]);
    return { transactionId: request.transactionId, fromAccountNumber: source.account_number, toAccountId: destination.id,
      toAccountNumber: destination.account_number, toOwnerId: destination.owner_id, toMaskedName: maskName(destination.owner_name) };
  }

  private async findCompleted(manager: EntityManager, transactionId: string): Promise<InternalTransferResult | null> {
    const [row] = await queryRows<TransferReplayRow>(manager,
      `SELECT fa.account_number AS from_number, ta.id AS to_id, ta.account_number AS to_number,
              ta.owner_id AS to_owner, ta.owner_name AS to_name
        FROM entries d JOIN accounts fa ON fa.id = d.account_id
        JOIN entries c ON c.reference_id = d.reference_id AND c.type = 'CREDIT'
        JOIN accounts ta ON ta.id = c.account_id WHERE d.reference_id = $1 AND d.type = 'DEBIT'`, [transactionId]);
    return row ? { transactionId, fromAccountNumber: row.from_number, toAccountId: row.to_id,
      toAccountNumber: row.to_number, toOwnerId: row.to_owner, toMaskedName: maskName(row.to_name) } : null;
  }
}
