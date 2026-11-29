import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { Role, UserContext } from '../../common/auth/user-context';
import { ErrorCode } from '../../common/error-codes';
import { queryRows } from '../../common/sql';
import { AccountAccess } from './account-access';
import { ACCOUNT_LOCK_NAMESPACE, ACCOUNT_PREFIX_SEARCH_LIMIT, MAX_OPEN_ACCOUNTS } from './account.constants';
import { accountNotFound, unprocessable } from './account-errors';
import { maskName } from '../../common/mask-name';
import { explainCloseFailure } from './account-failure';
import { AccountStatus } from '../../domain/enums/account-status.enum';
import { ACCOUNT_COLUMNS, AccountDetailDto, AccountDto, AccountRow, toAccountDto } from './account.mapper';
import { ListAccountsQuery } from './dto/list-accounts.query';
import { EntriesQuery } from './dto/entries.query';
import { Page } from '../../common/page';
import { vnDayStart, vnDayEndExclusive } from '../../common/vn-date';
import { EntryDto, EntryRow, toEntryDto } from './account.mapper';

@Injectable()
export class AccountsService {
  constructor(private readonly dataSource: DataSource, private readonly access: AccountAccess) {}

  async setStatus(id: string, status: AccountStatus): Promise<AccountDto> {
    const manager = this.dataSource.manager;
    const [row] = await queryRows<AccountRow>(manager,
      `UPDATE accounts SET status = $2, updated_at = now()
        WHERE id = $1 AND status NOT IN ('CLOSED', $2::account_status) RETURNING ${ACCOUNT_COLUMNS}`, [id, status]);
    if (row) return toAccountDto(row);
    const [current] = await queryRows<AccountRow>(manager, `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1`, [id]);
    if (!current) throw accountNotFound();
    if (current.status === AccountStatus.CLOSED) throw unprocessable(ErrorCode.ACCOUNT_CLOSED, 'Account is closed');
    return toAccountDto(current);
  }

  async close(user: UserContext, id: string): Promise<AccountDto> {
    const manager = this.dataSource.manager;
    const [row] = await queryRows<AccountRow>(manager,
      `UPDATE accounts SET status = 'CLOSED', closed_at = now(), updated_at = now()
        WHERE id = $1 AND owner_id = $2 AND status = 'ACTIVE' AND balance = 0 AND available_balance = 0
        RETURNING ${ACCOUNT_COLUMNS}`, [id, user.id]);
    if (row) return toAccountDto(row);
    const [current] = await queryRows<AccountRow>(manager,
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1 AND owner_id = $2`, [id, user.id]);
    throw explainCloseFailure(current);
  }

  async lookup(number: string) {
    const [row] = await queryRows<Pick<AccountRow, 'account_number' | 'owner_name' | 'status'>>(this.dataSource.manager,
      'SELECT account_number, owner_name, status FROM accounts WHERE account_number = $1', [number]);
    if (!row) throw accountNotFound();
    return { accountNumber: row.account_number, maskedName: maskName(row.owner_name), status: row.status };
  }

  async entries(user: UserContext, id: string, query: EntriesQuery): Promise<Page<EntryDto>> {
    if (query.from && query.to && query.from > query.to) {
      throw new ApiError(HttpStatus.BAD_REQUEST, { code: ErrorCode.VALIDATION_ERROR, message: 'from must be on or before to' });
    }
    const manager = this.dataSource.manager;
    await this.access.findVisible(manager, user, id);
    const where = ['account_id = $1'];
    const params: unknown[] = [id];
    if (query.from) { params.push(vnDayStart(query.from)); where.push(`created_at >= $${params.length}`); }
    if (query.to) { params.push(vnDayEndExclusive(query.to)); where.push(`created_at < $${params.length}`); }
    const filter = where.join(' AND ');
    const [{ total }] = await queryRows<{ total: number }>(manager, `SELECT count(*) AS total FROM entries WHERE ${filter}`, params);
    const rows = await queryRows<EntryRow>(manager,
      `SELECT id, type, amount, balance_after, reference_id, description, created_at FROM entries
        WHERE ${filter} ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, query.pageSize, query.offset]);
    return { items: rows.map(toEntryDto), page: query.page, pageSize: query.pageSize, total };
  }

  async list(user: UserContext, query: ListAccountsQuery): Promise<AccountDto[]> {
    if (user.role === Role.CUSTOMER) return this.select('owner_id = $1', [user.id]);
    if (query.number) return this.select('account_number LIKE $1', [`${query.number}%`], `account_number LIMIT ${ACCOUNT_PREFIX_SEARCH_LIMIT}`);
    if (query.ownerId) return this.select('owner_id = $1', [query.ownerId]);
    throw new ApiError(HttpStatus.BAD_REQUEST, { code: ErrorCode.VALIDATION_ERROR, message: 'ownerId or number is required' });
  }

  private async select(where: string, params: unknown[], orderBy = 'created_at'): Promise<AccountDto[]> {
    const rows = await queryRows<AccountRow>(this.dataSource.manager,
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE ${where} ORDER BY ${orderBy}`, params);
    return rows.map(toAccountDto);
  }

  async detail(user: UserContext, id: string): Promise<AccountDetailDto> {
    const manager = this.dataSource.manager;
    const account = await this.access.findVisible(manager, user, id);
    const holds = await queryRows<{ transaction_id: string; amount: number; created_at: Date }>(manager,
      `SELECT transaction_id, amount, created_at FROM holds WHERE account_id = $1 AND status = 'ACTIVE' ORDER BY created_at`, [id]);
    return { ...toAccountDto(account), activeHolds: holds.map((hold) => ({
      transactionId: hold.transaction_id, amount: hold.amount, createdAt: hold.created_at.toISOString(),
    })) };
  }

  async open(user: UserContext): Promise<AccountDto> {
    if (!user.name) throw new ApiError(HttpStatus.UNAUTHORIZED, { code: ErrorCode.UNAUTHORIZED, message: 'Missing owner name' });
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [ACCOUNT_LOCK_NAMESPACE, user.id]);
      const [{ count }] = await queryRows<{ count: number }>(manager,
        `SELECT count(*) AS count FROM accounts WHERE owner_id = $1 AND status <> 'CLOSED'`, [user.id]);
      if (count >= MAX_OPEN_ACCOUNTS) {
        throw unprocessable(ErrorCode.ACCOUNT_LIMIT_REACHED, `At most ${MAX_OPEN_ACCOUNTS} open accounts`);
      }
      const [row] = await queryRows<AccountRow>(manager,
        `INSERT INTO accounts (owner_id, owner_name) VALUES ($1, $2) RETURNING ${ACCOUNT_COLUMNS}`, [user.id, user.name]);
      return toAccountDto(row);
    });
  }
}
