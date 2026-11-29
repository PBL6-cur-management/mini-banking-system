import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../common/api-error';
import { Role, UserContext } from '../../common/auth/user-context';
import { ErrorCode } from '../../common/error-codes';
import { Page } from '../../common/page';
import { vnDayEndExclusive, vnDayStart } from '../../common/vn-date';
import { StaffTransactionDto, TransactionDetailForStaffDto, TransactionDto } from './dto/transaction.dto';
import { TransactionsQuery } from './dto/transactions.query';
import { transactionNotFound } from './transaction-errors';
import { toStaffTransactionDto, toStatusHistoryDto, toTransactionDto } from './transaction.mapper';
import { TransactionRepository } from './transaction.repository';

@Injectable()
export class TransactionQueryService {
  constructor(private readonly repo: TransactionRepository) {}

  async list(user: UserContext, q: TransactionsQuery): Promise<Page<TransactionDto | StaffTransactionDto>> {
    if (q.from && q.to && q.from > q.to) {
      throw new ApiError(HttpStatus.BAD_REQUEST, { code: ErrorCode.VALIDATION_ERROR, message: 'from must be on or before to' });
    }
    const staff = user.role === Role.STAFF;
    const { rows, total } = await this.repo.list(
      {
        userId: staff ? q.userId : user.id,
        id: staff ? q.id : undefined,
        kind: q.kind,
        status: q.status,
        from: q.from ? vnDayStart(q.from) : undefined,
        toExclusive: q.to ? vnDayEndExclusive(q.to) : undefined,
      },
      q,
    );
    return { items: rows.map(staff ? toStaffTransactionDto : toTransactionDto), page: q.page, pageSize: q.pageSize, total };
  }

  async get(user: UserContext, id: string): Promise<TransactionDto | TransactionDetailForStaffDto> {
    if (user.role !== Role.STAFF) {
      const row = await this.repo.findById(id, user.id);
      if (!row) throw transactionNotFound();
      return toTransactionDto(row);
    }
    const row = await this.repo.findById(id);
    if (!row) throw transactionNotFound();
    const history = await this.repo.history(id);
    return { ...toStaffTransactionDto(row), history: history.map(toStatusHistoryDto) };
  }
}
