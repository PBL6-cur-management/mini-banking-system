import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { ErrorCode } from '../../common/error-codes';
import { isUniqueViolation } from '../../common/pg-error';
import { queryRows } from '../../common/sql';
import {
  BillDto,
  BillLookupDto,
  BillLookupQuery,
  CreateSavedBillRequest,
  DeclineReason,
  InternalPaymentRequest,
  PaymentResultDto,
  SavedBillDto,
} from './payment.dto';

interface BillRow {
  id: string;
  billCode: string;
  customerCode: string;
  customerName: string;
  period: string;
  amount: number;
  status: BillDto['status'];
  paidAt: Date | null;
}
type SavedBillRow = Omit<SavedBillDto, 'createdAt'> & { createdAt: Date };
const RESULT_SELECT = `SELECT transaction_id AS "transactionId", status,
  decline_reason AS reason, provider_ref AS "providerRef" FROM payments`;
const SAVED_SELECT = `SELECT s.id, s.biller_code AS "billerCode", s.customer_code AS "customerCode",
  (SELECT b.customer_name FROM bills b WHERE b.biller_code = s.biller_code AND b.customer_code = s.customer_code
    ORDER BY b.period DESC, b.bill_code LIMIT 1) AS "customerName",
  s.nickname, (SELECT count(*) FROM bills b WHERE b.biller_code = s.biller_code
    AND b.customer_code = s.customer_code AND b.status = 'UNPAID') AS "unpaidCount",
  s.created_at AS "createdAt" FROM saved_bills s`;
const billNotFound = () =>
  new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.BILL_NOT_FOUND, message: 'Bill not found' });
const alreadySaved = () =>
  new ApiError(HttpStatus.CONFLICT, { code: ErrorCode.ALREADY_EXISTS, message: 'Bill already saved' });

@Injectable()
export class PaymentsService {
  constructor(private readonly db: DataSource) {}

  billers(): Promise<{ code: string; name: string; category: 'ELECTRICITY' | 'WATER' | 'INTERNET' }[]> {
    return queryRows(this.db.manager, 'SELECT code, name, category FROM billers ORDER BY code', []);
  }

  async lookup(query: BillLookupQuery): Promise<BillLookupDto> {
    const rows = await queryRows<BillRow>(
      this.db.manager,
      `SELECT id, bill_code AS "billCode",
      customer_code AS "customerCode", customer_name AS "customerName", period, amount, status, paid_at AS "paidAt"
      FROM bills WHERE biller_code = $1 AND customer_code = $2
      ORDER BY CASE WHEN status = 'UNPAID' THEN 0 ELSE 1 END, period DESC, bill_code`,
      [query.billerCode, query.customerCode],
    );
    if (!rows.length) throw billNotFound();
    return {
      ...query,
      customerName: rows[0].customerName,
      bills: rows.map((row) => ({
        billCode: row.billCode,
        period: row.period,
        amount: row.amount,
        status: row.status,
        paidAt: row.paidAt?.toISOString() ?? null,
      })),
    };
  }

  async saved(userId: string): Promise<SavedBillDto[]> {
    const rows = await queryRows<SavedBillRow>(
      this.db.manager,
      `${SAVED_SELECT} WHERE s.user_id = $1 ORDER BY s.created_at, s.id`,
      [userId],
    );
    return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
  }

  async save(userId: string, request: CreateSavedBillRequest): Promise<SavedBillDto> {
    try {
      return await this.db.transaction(async (manager) => {
        // Serialize all additions for a user so concurrent requests cannot exceed ten entries.
        await manager.query('SELECT pg_advisory_xact_lock(3, hashtext($1))', [userId]);
        const [duplicate] = await queryRows<{ id: string }>(
          manager,
          'SELECT id FROM saved_bills WHERE user_id = $1 AND biller_code = $2 AND customer_code = $3',
          [userId, request.billerCode, request.customerCode],
        );
        if (duplicate) throw alreadySaved();
        const [{ count }] = await queryRows<{ count: number }>(
          manager,
          'SELECT count(*) AS count FROM saved_bills WHERE user_id = $1',
          [userId],
        );
        if (count >= 10)
          throw new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, {
            code: ErrorCode.LIMIT_EXCEEDED,
            message: 'At most 10 saved bills',
          });
        const [bill] = await queryRows<{ id: string }>(
          manager,
          'SELECT id FROM bills WHERE biller_code = $1 AND customer_code = $2 LIMIT 1',
          [request.billerCode, request.customerCode],
        );
        if (!bill) throw billNotFound();
        const [saved] = await queryRows<{ id: string }>(
          manager,
          'INSERT INTO saved_bills(user_id, biller_code, customer_code, nickname) VALUES ($1, $2, $3, $4) RETURNING id',
          [userId, request.billerCode, request.customerCode, request.nickname],
        );
        const [row] = await queryRows<SavedBillRow>(manager, `${SAVED_SELECT} WHERE s.id = $1`, [saved.id]);
        return { ...row, createdAt: row.createdAt.toISOString() };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'uq_saved_bills')) throw alreadySaved();
      throw error;
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    const [row] = await queryRows<{ id: string }>(
      this.db.manager,
      'DELETE FROM saved_bills WHERE id = $1 AND user_id = $2 RETURNING id',
      [id, userId],
    );
    if (!row) throw new ApiError(HttpStatus.NOT_FOUND, { code: ErrorCode.NOT_FOUND, message: 'Saved bill not found' });
  }

  private async result(manager: EntityManager, transactionId: string): Promise<PaymentResultDto | undefined> {
    return (
      await queryRows<PaymentResultDto>(manager, `${RESULT_SELECT} WHERE transaction_id = $1`, [transactionId])
    )[0];
  }

  async pay(request: InternalPaymentRequest): Promise<PaymentResultDto> {
    let result: PaymentResultDto;
    try {
      result = await this.db.transaction(async (manager) => {
        const existing = await this.result(manager, request.transactionId);
        if (existing) return existing;
        const [bill] = await queryRows<BillRow>(
          manager,
          `SELECT id, customer_code AS "customerCode", amount, status
          FROM bills WHERE biller_code = $1 AND bill_code = $2 FOR UPDATE`,
          [request.billerCode, request.billCode],
        );
        let reason: DeclineReason | null = null;
        if (!bill) reason = 'BILL_NOT_FOUND';
        else if (bill.status === 'PAID') reason = 'BILL_ALREADY_PAID';
        else if (bill.amount !== request.amount) reason = 'AMOUNT_MISMATCH';
        else if (bill.customerCode.startsWith('FAIL')) reason = 'PAYMENT_DECLINED';
        else if (bill.customerCode.startsWith('SLOW')) await delay(10_000);
        const providerRef = reason ? null : `SIM-${randomUUID()}`;
        // Unique transaction_id is the arbiter between concurrent pay and resolve.
        // A conflicting INSERT aborts this transaction, including any bill changes.
        await manager.query(
          `INSERT INTO payments(transaction_id, bill_id, amount, status, decline_reason, provider_ref)
          VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            request.transactionId,
            bill?.id ?? null,
            request.amount,
            reason ? 'DECLINED' : 'SUCCEEDED',
            reason,
            providerRef,
          ],
        );
        if (!reason) await manager.query("UPDATE bills SET status = 'PAID', paid_at = now() WHERE id = $1", [bill.id]);
        return { transactionId: request.transactionId, status: reason ? 'DECLINED' : 'SUCCEEDED', reason, providerRef };
      });
    } catch (error) {
      if (!isUniqueViolation(error, 'uq_payments_transaction')) throw error;
      // Read only after rollback: the winning result is now committed and visible.
      const existing = await this.result(this.db.manager, request.transactionId);
      if (!existing) throw error;
      result = existing;
    }
    return this.paymentResponse(result);
  }

  private paymentResponse(result: PaymentResultDto): PaymentResultDto {
    if (result.status === 'SUCCEEDED') return result;
    const code = result.status === 'CANCELLED' ? ErrorCode.TIMEOUT_CANCELLED : result.reason!;
    throw new ApiError(code === ErrorCode.BILL_NOT_FOUND ? HttpStatus.NOT_FOUND : HttpStatus.UNPROCESSABLE_ENTITY, {
      code,
      message:
        code === ErrorCode.TIMEOUT_CANCELLED
          ? 'Payment cancelled during timeout recovery'
          : `Payment declined: ${code}`,
    });
  }

  async resolve(transactionId: string): Promise<PaymentResultDto> {
    // ON CONFLICT waits for an uncommitted payment, or commits the cancellation
    // sentinel first so a later payment cannot mark the bill paid.
    await this.db.query(
      `INSERT INTO payments(transaction_id, status) VALUES ($1, 'CANCELLED')
      ON CONFLICT ON CONSTRAINT uq_payments_transaction DO NOTHING`,
      [transactionId],
    );
    return (await this.result(this.db.manager, transactionId))!;
  }
}
