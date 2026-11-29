import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { isUniqueViolation } from '../../common/pg-error';
import { queryRows } from '../../common/sql';
import { BENEFICIARY_LOCK_NAMESPACE, MAX_BENEFICIARIES } from '../accounts/account.constants';
import { accountNotFound, unprocessable } from '../accounts/account-errors';
import { BENEFICIARY_SELECT, BeneficiaryDto, BeneficiaryRow, toBeneficiaryDto } from './beneficiary.mapper';
import { CreateBeneficiaryRequest } from './dto/create-beneficiary.request';

const BENEFICIARY_UNIQUE_CONSTRAINT = 'uq_beneficiaries_user_number';
export const beneficiaryNotFound = () => new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'Beneficiary not found' });

@Injectable()
export class BeneficiariesService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string): Promise<BeneficiaryDto[]> {
    return (await queryRows<BeneficiaryRow>(this.dataSource.manager,
      `${BENEFICIARY_SELECT} WHERE b.user_id = $1 ORDER BY b.created_at`, [userId])).map(toBeneficiaryDto);
  }
  private async get(userId: string, id: string): Promise<BeneficiaryDto> {
    const [row] = await queryRows<BeneficiaryRow>(this.dataSource.manager,
      `${BENEFICIARY_SELECT} WHERE b.user_id = $1 AND b.id = $2`, [userId, id]);
    if (!row) throw beneficiaryNotFound();
    return toBeneficiaryDto(row);
  }
  async create(userId: string, request: CreateBeneficiaryRequest): Promise<BeneficiaryDto> {
    try {
      const id = await this.dataSource.transaction(async (manager) => {
        await manager.query('SELECT pg_advisory_xact_lock($1, hashtext($2))', [BENEFICIARY_LOCK_NAMESPACE, userId]);
        const [{ count }] = await queryRows<{ count: number }>(manager, 'SELECT count(*) AS count FROM beneficiaries WHERE user_id = $1', [userId]);
        if (count >= MAX_BENEFICIARIES) throw unprocessable(ErrorCode.LIMIT_EXCEEDED, `At most ${MAX_BENEFICIARIES} beneficiaries`);
        const [account] = await queryRows<{ id: string }>(manager, 'SELECT id FROM accounts WHERE account_number = $1', [request.accountNumber]);
        if (!account) throw accountNotFound();
        const [row] = await queryRows<{ id: string }>(manager,
          'INSERT INTO beneficiaries (user_id, account_id, account_number, nickname) VALUES ($1, $2, $3, $4) RETURNING id',
          [userId, account.id, request.accountNumber, request.nickname]);
        return row.id;
      });
      return this.get(userId, id);
    } catch (error) {
      if (isUniqueViolation(error, BENEFICIARY_UNIQUE_CONSTRAINT)) {
        throw new ApiError(HttpStatus.CONFLICT, { code: ErrorCode.ALREADY_EXISTS, message: 'Beneficiary already saved' });
      }
      throw error;
    }
  }
  async rename(userId: string, id: string, nickname: string): Promise<BeneficiaryDto> {
    const [row] = await queryRows<{ id: string }>(this.dataSource.manager,
      'UPDATE beneficiaries SET nickname = $3 WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId, nickname]);
    if (!row) throw beneficiaryNotFound();
    return this.get(userId, id);
  }
  async remove(userId: string, id: string): Promise<void> {
    const [row] = await queryRows<{ id: string }>(this.dataSource.manager,
      'DELETE FROM beneficiaries WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
    if (!row) throw beneficiaryNotFound();
  }
}
