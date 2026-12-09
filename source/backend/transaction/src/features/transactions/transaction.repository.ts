import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { PageQuery } from '../../common/page';
import { queryRows } from '../../common/sql';
import { vnDayEndExclusive, vnDayStart } from '../../common/vn-date';
import { DAILY_TRANSFER_LIMIT, MAX_AMOUNT, RECOVERY_BATCH } from './transaction.constants';
import { Actor } from './domain/actor';
import { FailureReason } from './domain/failure-reason';
import { HistoryRow, TransactionRow } from './domain/transaction-row';
import { TxnKind } from './domain/txn-kind';
import { TxnStatus } from './domain/txn-status';

export interface NewTransaction {
  userId: string;
  key: string;
  requestHash: string;
  kind: TxnKind;
  amount: number;
  fromAccountId: string;
  toAccountNumber: string | null;
  billerCode: string | null;
  billCode: string | null;
  description: string | null;
}

export interface TransitionPatch {
  fromAccountNumber?: string;
  toAccountId?: string;
  toUserId?: string;
  toMaskedName?: string;
}

export interface TransitionOptions {
  actor: Actor;
  note?: string | null;
  failureReason?: FailureReason | null;
  patch?: TransitionPatch;
}

export interface TransactionFilter {
  userId?: string;
  id?: string;
  kind?: TxnKind;
  status?: TxnStatus;
  from?: Date;
  toExclusive?: Date;
}

export interface DailyTransferLimitResponse {
  date: string;
  dailyLimit: number;
  perTransactionLimit: number;
  usedAmount: number;
  remainingAmount: number;
  usedCount: number;
  utilizationPercent: number;
}

interface SagaSummary {
  total: number;
  completed: number;
  failed: number;
  inProgress: number;
}

export function sagaLimit(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(50, Math.trunc(value))) : 25;
}

const COLUMNS = `id, user_id, idempotency_key, request_hash, kind, status, failure_reason, amount, from_account_id,
  from_account_number, to_account_number, to_account_id, to_user_id, to_masked_name, biller_code, bill_code,
  description, created_at, updated_at, completed_at`;

@Injectable()
export class TransactionRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** Inserts with ON CONFLICT; `created: false` returns the row that already holds this key. */
  createIdempotent(t: NewTransaction): Promise<{ row: TransactionRow; created: boolean }> {
    return this.dataSource.transaction(async (m) => {
      const [inserted] = await queryRows<TransactionRow>(
        m,
        `INSERT INTO transactions (user_id, idempotency_key, request_hash, kind, amount, from_account_id,
                                   to_account_number, biller_code, bill_code, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (user_id, idempotency_key) DO NOTHING
         RETURNING ${COLUMNS}`,
        [t.userId, t.key, t.requestHash, t.kind, t.amount, t.fromAccountId, t.toAccountNumber, t.billerCode, t.billCode, t.description],
      );
      if (inserted) {
        await this.insertHistory(m, inserted.id, null, TxnStatus.PENDING, Actor.REQUEST, null);
        return { row: inserted, created: true };
      }
      const [existing] = await queryRows<TransactionRow>(
        m,
        `SELECT ${COLUMNS} FROM transactions WHERE user_id = $1 AND idempotency_key = $2`,
        [t.userId, t.key],
      );
      return { row: existing, created: false };
    });
  }

  /** Conditional move `from → to`. Returns null when another actor moved it first. */
  transition(id: string, from: TxnStatus, to: TxnStatus, o: TransitionOptions): Promise<TransactionRow | null> {
    return this.dataSource.transaction(async (m) => {
      const p = o.patch ?? {};
      const [row] = await queryRows<TransactionRow>(
        m,
        `UPDATE transactions
            SET status = $3::txn_status,
                failure_reason = $4::txn_failure_reason,
                from_account_number = COALESCE($5, from_account_number),
                to_account_id = COALESCE($6::uuid, to_account_id),
                to_user_id = COALESCE($7::uuid, to_user_id),
                to_masked_name = COALESCE($8, to_masked_name),
                completed_at = CASE WHEN $3::txn_status IN ('COMPLETED', 'FAILED') THEN now() ELSE completed_at END,
                updated_at = now()
          WHERE id = $1 AND status = $2::txn_status
          RETURNING ${COLUMNS}`,
        [id, from, to, o.failureReason ?? null, p.fromAccountNumber ?? null, p.toAccountId ?? null, p.toUserId ?? null, p.toMaskedName ?? null],
      );
      if (!row) return null;
      await this.insertHistory(m, id, from, to, o.actor, o.note ?? null);
      return row;
    });
  }

  /** The FailureReason recorded when the transaction entered COMPENSATING. */
  async compensationReason(id: string): Promise<string | null> {
    const [h] = await queryRows<{ note: string | null }>(
      this.dataSource.manager,
      `SELECT note FROM transaction_status_history
        WHERE transaction_id = $1 AND to_status = 'COMPENSATING' ORDER BY id DESC LIMIT 1`,
      [id],
    );
    return h?.note ?? null;
  }

  async findById(id: string, userId?: string): Promise<TransactionRow | null> {
    const params: unknown[] = [id];
    const owner = userId ? (params.push(userId), ` AND user_id = $2`) : '';
    const [row] = await queryRows<TransactionRow>(
      this.dataSource.manager,
      `SELECT ${COLUMNS} FROM transactions WHERE id = $1${owner}`,
      params,
    );
    return row ?? null;
  }

  async list(f: TransactionFilter, page: PageQuery): Promise<{ rows: TransactionRow[]; total: number }> {
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown): void => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (f.userId) add('user_id = ?', f.userId);
    if (f.id) add('id = ?', f.id);
    if (f.kind) add('kind = ?', f.kind);
    if (f.status) add('status = ?', f.status);
    if (f.from) add('created_at >= ?', f.from);
    if (f.toExclusive) add('created_at < ?', f.toExclusive);
    const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const m = this.dataSource.manager;
    const [{ total }] = await queryRows<{ total: number }>(m, `SELECT count(*) AS total FROM transactions ${filter}`, params);
    const rows = await queryRows<TransactionRow>(
      m,
      `SELECT ${COLUMNS} FROM transactions ${filter}
        ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, page.pageSize, page.offset],
    );
    return { rows, total };
  }

  history(id: string): Promise<HistoryRow[]> {
    return queryRows<HistoryRow>(
      this.dataSource.manager,
      `SELECT from_status, to_status, actor, note, created_at FROM transaction_status_history
        WHERE transaction_id = $1 ORDER BY id`,
      [id],
    );
  }

  findRecentSagasWithHistory(limit = 25, kind?: string) {
    const filter = kind === undefined ? '' : 'WHERE kind = $1';
    const params = kind === undefined ? [] : [kind];
    return this.dataSource.transaction('REPEATABLE READ', async m => {
      const rows = await queryRows<TransactionRow>(m,
        `SELECT ${COLUMNS} FROM transactions ${filter}
         ORDER BY created_at DESC, id DESC LIMIT $${params.length + 1}`, [...params, sagaLimit(limit)]);
      const [summary] = await queryRows<SagaSummary>(m,
        `SELECT count(*) AS total,
                count(*) FILTER (WHERE status = 'COMPLETED') AS completed,
                count(*) FILTER (WHERE status = 'FAILED') AS failed,
                count(*) FILTER (WHERE status NOT IN ('COMPLETED', 'FAILED')) AS "inProgress"
           FROM transactions ${filter}`, params);
      const history = await queryRows<HistoryRow & { id: string; transaction_id: string }>(m,
        `SELECT h.id::text AS id, transaction_id, from_status, to_status, actor, note, created_at
           FROM transaction_status_history h WHERE transaction_id = ANY($1::uuid[])
          ORDER BY created_at ASC, h.id ASC`, [rows.map(row => row.id)]);
      const steps = new Map<string, typeof history>();
      for (const h of history) {
        const group = steps.get(h.transaction_id);
        if (group) group.push(h);
        else steps.set(h.transaction_id, [h]);
      }
      const items = rows.map(t => ({
        id: t.id, kind: t.kind, status: t.status, amount: t.amount,
        fromAccountId: t.from_account_id, toAccountId: t.to_account_id,
        billerCode: t.biller_code, billReference: t.bill_code, holdId: null, paymentId: null,
        failureReason: t.failure_reason, createdAt: t.created_at.toISOString(), updatedAt: t.updated_at.toISOString(),
        durationMs: Math.max(0, t.updated_at.getTime() - t.created_at.getTime()),
        steps: (steps.get(t.id) ?? []).map(h => ({
          id: h.id, fromStatus: h.from_status, toStatus: h.to_status, actor: h.actor,
          note: h.note, createdAt: h.created_at.toISOString(),
        })),
      }));
      return { items, summary };
    });
  }

  async getDailyTransferUsage(userId: string): Promise<DailyTransferLimitResponse> {
    const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const [usage] = await queryRows<{ used: string; count: number }>(this.dataSource.manager,
      `SELECT COALESCE(sum(amount), 0) AS used, count(*) AS count FROM transactions
        WHERE user_id = $1 AND kind = 'TRANSFER' AND status IN ('COMPLETED', 'PENDING')
          AND created_at >= $2 AND created_at < $3`, [userId, vnDayStart(date), vnDayEndExclusive(date)]);
    const usedAmount = Number(usage.used);
    return {
      date, dailyLimit: DAILY_TRANSFER_LIMIT, perTransactionLimit: MAX_AMOUNT,
      usedAmount, remainingAmount: Math.max(0, DAILY_TRANSFER_LIMIT - usedAmount), usedCount: usage.count,
      utilizationPercent: Math.min(100, Math.round(usedAmount / DAILY_TRANSFER_LIMIT * 1000) / 10),
    };
  }

  findStuck(olderThanSeconds: number, limit = RECOVERY_BATCH): Promise<TransactionRow[]> {
    return queryRows<TransactionRow>(
      this.dataSource.manager,
      `SELECT ${COLUMNS} FROM transactions
        WHERE status NOT IN ('COMPLETED', 'FAILED') AND updated_at < now() - make_interval(secs => $1)
        ORDER BY updated_at LIMIT $2`,
      [olderThanSeconds, limit],
    );
  }

  private insertHistory(m: EntityManager, id: string, from: TxnStatus | null, to: TxnStatus, actor: Actor, note: string | null): Promise<unknown> {
    return m.query(
      `INSERT INTO transaction_status_history (transaction_id, from_status, to_status, actor, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, from, to, actor, note],
    );
  }
}
