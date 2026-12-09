import { Injectable, HttpStatus } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ApiError } from '../../common/api-error';
import { UserContext } from '../../common/auth/user-context';
import { checkDate, dateRange, dates, DAY, invalid, localDate } from './report.utils';

type Kind = 'TRANSFER' | 'BILL_PAYMENT' | 'DEPOSIT' | 'WITHDRAWAL';
interface Activity {
  kind: Kind;
  status: 'COMPLETED' | 'FAILED';
  amount: string;
  user_id: string;
  account_id: string;
  account_number: string | null;
  counterparty_user_id: string | null;
  counterparty_account_id: string | null;
  counterparty_account_number: string | null;
  biller_code: string | null;
  bill_code: string | null;
  failure_reason: string | null;
  transaction_id: string | null;
  cash_operation_id: string | null;
  occurred_at: Date;
  local_date: string;
}
interface Group {
  kind: Kind;
  status: 'COMPLETED' | 'FAILED';
  failure_reason: string | null;
  biller_code: string | null;
  tx_count: string | number;
  total_amount: string | number;
}
@Injectable()
export class ReportService {
  constructor(private readonly db: DataSource) {}
  async dataAsOf(): Promise<string | null> {
    const [row] = await this.db.query('SELECT MAX(occurred_at) AS value FROM activity_records');
    return row.value ? new Date(row.value).toISOString() : null;
  }
  private async activities(
    userId: string,
    from: string,
    to: string,
    accountId?: string,
    completedOnly = false,
  ): Promise<Activity[]> {
    return this.db.query(
      `SELECT *,local_date::text AS local_date FROM activity_records WHERE local_date BETWEEN $2::date AND $3::date
      AND ((user_id=$1::uuid ${accountId ? 'AND account_id=$4::uuid' : ''}) OR
      (kind='TRANSFER' AND counterparty_user_id=$1::uuid ${accountId ? 'AND counterparty_account_id=$4::uuid' : ''}))
      ${completedOnly ? "AND status='COMPLETED'" : ''}
      ORDER BY occurred_at,id`,
      accountId ? [userId, from, to, accountId] : [userId, from, to],
    );
  }
  private directions(row: Activity, userId: string, accountId?: string): ('IN' | 'OUT')[] {
    const result: ('IN' | 'OUT')[] = [];
    const ownSource = row.user_id === userId && (!accountId || row.account_id === accountId);
    const ownDest = row.counterparty_user_id === userId && (!accountId || row.counterparty_account_id === accountId);
    if (row.kind === 'DEPOSIT' && ownSource) result.push('IN');
    if (row.kind === 'TRANSFER' && ownDest && (accountId || row.user_id !== userId)) result.push('IN');
    if (
      ownSource &&
      row.kind !== 'DEPOSIT' &&
      (row.kind !== 'TRANSFER' || accountId || row.counterparty_user_id !== userId)
    )
      result.push('OUT');
    return result;
  }
  async monthly(user: UserContext, month = localDate().slice(0, 7), accountId?: string) {
    if (month > localDate().slice(0, 7)) invalid('month must not be in the future');
    const first = month + '-01';
    checkDate(first);
    const start = new Date(first + 'T00:00:00Z');
    const last = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    const prevFirst = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
    const prevLast = new Date(start.getTime() - DAY).toISOString().slice(0, 10);
    const rows = await this.activities(user.id, prevFirst, last, accountId);
    const daily = dates(first, last).map((date) => ({ date, in: 0, out: 0 }));
    const inBreakdown = { transferIn: 0, deposit: 0 };
    const billers = new Map<string, { billerCode: string; count: number; amount: number }>();
    const outBreakdown = {
      transferOut: 0,
      withdrawal: 0,
      billPayments: [] as { billerCode: string; count: number; amount: number }[],
    };
    const previousMonth = { totalIn: 0, totalOut: 0 };
    let failedCount = 0,
      totalIn = 0,
      totalOut = 0;
    for (const row of rows) {
      const current = row.local_date >= first;
      if (row.status === 'FAILED') {
        if (current && row.user_id === user.id && (!accountId || row.account_id === accountId)) failedCount++;
        continue;
      }
      for (const direction of this.directions(row, user.id, accountId)) {
        const amount = Number(row.amount);
        if (!current) {
          if (direction === 'IN') previousMonth.totalIn += amount;
          else previousMonth.totalOut += amount;
          continue;
        }
        const day = daily.find((day) => day.date === row.local_date)!;
        if (direction === 'IN') {
          totalIn += amount;
          day.in += amount;
          if (row.kind === 'TRANSFER') inBreakdown.transferIn += amount;
          else inBreakdown.deposit += amount;
        } else {
          totalOut += amount;
          day.out += amount;
          if (row.kind === 'TRANSFER') outBreakdown.transferOut += amount;
          else if (row.kind === 'WITHDRAWAL') outBreakdown.withdrawal += amount;
          else if (row.kind === 'BILL_PAYMENT') {
            const code = row.biller_code!;
            const item = billers.get(code) ?? { billerCode: code, count: 0, amount: 0 };
            item.count++;
            item.amount += amount;
            billers.set(code, item);
          }
        }
      }
    }
    outBreakdown.billPayments = [...billers.values()].sort((a, b) => a.billerCode.localeCompare(b.billerCode));
    return {
      month,
      accountId: accountId ?? null,
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      inBreakdown,
      outBreakdown,
      failedCount,
      daily,
      previousMonth,
      dataAsOf: await this.dataAsOf(),
    };
  }
  async cashflow(user: UserContext, days = 14, accountId?: string) {
    const to = localDate();
    const from = new Date(Date.parse(to) - (days - 1) * DAY).toISOString().slice(0, 10);
    if (accountId) {
      const [account] = await this.db.query(
        `SELECT 1 FROM activity_records WHERE (account_id=$2::uuid AND user_id=$1::uuid)
        OR (counterparty_account_id=$2::uuid AND counterparty_user_id=$1::uuid) LIMIT 1`,
        [user.id, accountId],
      );
      if (!account)
        throw new ApiError(HttpStatus.NOT_FOUND, {
          code: 'ACCOUNT_NOT_FOUND',
          message: 'Account not found in report data',
        });
    }
    const rows = await this.activities(user.id, from, to, accountId, true);
    const series = dates(from, to).map((date) => ({
      date,
      label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
      inflow: 0,
      outflow: 0,
      net: 0,
      count: 0,
    }));
    const daily = new Map(series.map((day) => [day.date, day]));
    const totals = { inflow: 0, outflow: 0, net: 0, count: 0 };
    const byKind = { transferIn: 0, transferOut: 0, deposit: 0, withdrawal: 0, billPayment: 0 };
    for (const row of rows) {
      const day = daily.get(row.local_date)!;
      const amount = Number(row.amount);
      for (const direction of this.directions(row, user.id, accountId)) {
        if (direction === 'IN') {
          day.inflow += amount;
          totals.inflow += amount;
          if (row.kind === 'TRANSFER') byKind.transferIn += amount;
          else if (row.kind === 'DEPOSIT') byKind.deposit += amount;
        } else {
          day.outflow += amount;
          totals.outflow += amount;
          if (row.kind === 'TRANSFER') byKind.transferOut += amount;
          else if (row.kind === 'WITHDRAWAL') byKind.withdrawal += amount;
          else if (row.kind === 'BILL_PAYMENT') byKind.billPayment += amount;
        }
        day.net = day.inflow - day.outflow;
        day.count++;
        totals.count++;
      }
    }
    totals.net = totals.inflow - totals.outflow;
    return { days, from, to, dataAsOf: await this.dataAsOf(), totals, byKind, series };
  }
  async transactions(user: UserContext, accountId: string, from: string, to: string) {
    dateRange(from, to);
    const [account] = await this.db.query(
      `SELECT COALESCE(CASE WHEN account_id=$2::uuid AND user_id=$1::uuid THEN account_number END,
      CASE WHEN counterparty_account_id=$2::uuid AND counterparty_user_id=$1::uuid THEN counterparty_account_number END) AS number
      FROM activity_records WHERE (account_id=$2::uuid AND user_id=$1::uuid) OR (counterparty_account_id=$2::uuid AND counterparty_user_id=$1::uuid)
      ORDER BY CASE WHEN account_id=$2::uuid AND user_id=$1::uuid THEN account_number ELSE counterparty_account_number END NULLS LAST,
      occurred_at DESC,id DESC LIMIT 1`,
      [user.id, accountId],
    );
    if (!account)
      throw new ApiError(HttpStatus.NOT_FOUND, {
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Account not found in report data',
      });
    const records = await this.activities(user.id, from, to, accountId);
    const rows = records.flatMap((row) =>
      this.directions(row, user.id, accountId).map((direction) => ({
        occurredAt: new Date(row.occurred_at).toISOString(),
        kind: row.kind,
        direction,
        counterparty:
          row.kind === 'TRANSFER'
            ? ((direction === 'IN' ? row.account_number : row.counterparty_account_number) ?? '')
            : row.kind === 'BILL_PAYMENT'
              ? `${row.biller_code ?? ''} ${row.bill_code ?? ''}`.trim()
              : row.kind === 'DEPOSIT'
                ? 'Nạp tại quầy'
                : 'Rút tại quầy',
        amount: Number(row.amount),
        status: row.status,
        failureReason: row.failure_reason,
        referenceId: (row.transaction_id ?? row.cash_operation_id)!,
      })),
    );
    const totals = rows.reduce(
      (sum, row) => {
        if (row.status === 'COMPLETED') sum[row.direction === 'IN' ? 'in' : 'out'] += row.amount;
        return sum;
      },
      { in: 0, out: 0 },
    );
    return {
      accountId,
      accountNumber: account.number ?? '',
      ownerName: user.name,
      from,
      to,
      rows,
      totals,
      dataAsOf: await this.dataAsOf(),
    };
  }
  async daily(date = localDate()) {
    checkDate(date);
    return this.db.transaction('REPEATABLE READ', async (manager) => {
      const [day] = await manager.query('SELECT state FROM summary_days WHERE local_date=$1::date', [date]);
      const source = date < localDate() && day?.state === 'FRESH' ? ('SUMMARY' as const) : ('LIVE' as const);
      const groups: Group[] = await manager.query(
        source === 'SUMMARY'
          ? 'SELECT kind,status,failure_reason,biller_code,tx_count,total_amount FROM daily_summaries WHERE local_date=$1::date'
          : 'SELECT kind,status,failure_reason,biller_code,COUNT(*) AS tx_count,SUM(amount) AS total_amount FROM activity_records WHERE local_date=$1::date GROUP BY kind,status,failure_reason,biller_code',
        [date],
      );
      const byKind = new Map<string, { kind: Kind; status: 'COMPLETED' | 'FAILED'; count: number; amount: number }>();
      const reasons = new Map<string, number>();
      let failures = 0,
        transactions = 0;
      for (const group of groups) {
        const key = group.kind + group.status,
          item = byKind.get(key) ?? { kind: group.kind, status: group.status, count: 0, amount: 0 };
        item.count += Number(group.tx_count);
        item.amount += Number(group.total_amount);
        byKind.set(key, item);
        if (group.kind === 'TRANSFER' || group.kind === 'BILL_PAYMENT') {
          transactions += Number(group.tx_count);
          if (group.status === 'FAILED') failures += Number(group.tx_count);
        }
        if (group.status === 'FAILED') {
          const reason = group.failure_reason ?? 'UNKNOWN';
          reasons.set(reason, (reasons.get(reason) ?? 0) + Number(group.tx_count));
        }
      }
      const from = new Date(Date.parse(date) - 6 * DAY).toISOString().slice(0, 10);
      const last: { date: string; count: string; amount: string }[] = await manager.query(
        `SELECT local_date::text AS date,COUNT(*) AS count,SUM(amount) AS amount FROM activity_records
        WHERE local_date BETWEEN $1::date AND $2::date AND status='COMPLETED' GROUP BY local_date`,
        [from, date],
      );
      const [watermark] = await manager.query('SELECT MAX(occurred_at) AS value FROM activity_records');
      return {
        date,
        source,
        byKind: [...byKind.values()].sort((a, b) => (a.kind + a.status).localeCompare(b.kind + b.status)),
        failureRate: transactions ? failures / transactions : 0,
        failureReasons: [...reasons]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([reason, count]) => ({ reason, count })),
        last7Days: dates(from, date).map((date) => {
          const item = last.find((item) => item.date === date);
          return { date, count: Number(item?.count ?? 0), amount: Number(item?.amount ?? 0) };
        }),
        dataAsOf: watermark.value ? new Date(watermark.value).toISOString() : null,
      };
    });
  }
  async billers(from: string, to: string) {
    dateRange(from, to);
    const groups: Group[] = await this.db.query(
      `SELECT biller_code,status,failure_reason,COUNT(*) AS tx_count,SUM(amount) AS total_amount FROM activity_records
      WHERE kind='BILL_PAYMENT' AND local_date BETWEEN $1::date AND $2::date GROUP BY biller_code,status,failure_reason ORDER BY biller_code,status,failure_reason`,
      [from, to],
    );
    const map = new Map<
      string,
      {
        billerCode: string;
        succeededCount: number;
        succeededAmount: number;
        failures: { reason: string; count: number }[];
      }
    >();
    for (const group of groups) {
      const code = group.biller_code!,
        item = map.get(code) ?? { billerCode: code, succeededCount: 0, succeededAmount: 0, failures: [] };
      if (group.status === 'COMPLETED') {
        item.succeededCount += Number(group.tx_count);
        item.succeededAmount += Number(group.total_amount);
      } else item.failures.push({ reason: group.failure_reason ?? 'UNKNOWN', count: Number(group.tx_count) });
      map.set(code, item);
    }
    return { from, to, billers: [...map.values()], dataAsOf: await this.dataAsOf() };
  }
}
