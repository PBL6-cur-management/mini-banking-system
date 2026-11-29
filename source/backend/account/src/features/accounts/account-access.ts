import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Role, UserContext } from '../../common/auth/user-context';
import { queryRows } from '../../common/sql';
import { accountNotFound } from './account-errors';
import { ACCOUNT_COLUMNS, AccountRow } from './account.mapper';

@Injectable()
export class AccountAccess {
  async findVisible(manager: EntityManager, user: UserContext, id: string, lock = false): Promise<AccountRow> {
    const ownerFilter = user.role === Role.CUSTOMER ? 'AND owner_id = $2' : '';
    const params = user.role === Role.CUSTOMER ? [id, user.id] : [id];
    const [row] = await queryRows<AccountRow>(manager,
      `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = $1 ${ownerFilter}${lock ? ' FOR UPDATE' : ''}`, params);
    if (!row) throw accountNotFound();
    return row;
  }
}
