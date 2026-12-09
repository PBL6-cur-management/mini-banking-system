const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { ReportService } = require('../dist/modules/reports/report.service');
const { ActivityRecorder, parseEvent } = require('../dist/modules/reports/activity-recorder');
const { dateRange, csv, localDate } = require('../dist/modules/reports/report.utils');
const user = { id: randomUUID(), role: 'CUSTOMER', name: 'Nguyễn Văn An' };
const accountId = randomUUID();
const otherAccount = randomUUID();
const otherUser = randomUUID();
function row(patch = {}) {
  return {
    kind: 'TRANSFER',
    status: 'COMPLETED',
    amount: '100',
    user_id: user.id,
    account_id: accountId,
    account_number: '1000000001',
    counterparty_user_id: otherUser,
    counterparty_account_id: otherAccount,
    counterparty_account_number: '1000000002',
    biller_code: null,
    bill_code: null,
    failure_reason: null,
    transaction_id: randomUUID(),
    cash_operation_id: null,
    occurred_at: new Date('2026-11-02T08:00:00Z'),
    local_date: '2026-11-02',
    ...patch,
  };
}
test('monthly money excludes failures and self transfers without filter, includes received transfers and prior month', async () => {
  const rows = [
    row(),
    row({ user_id: otherUser, counterparty_user_id: user.id, amount: '300' }),
    row({ kind: 'DEPOSIT', amount: '200' }),
    row({ kind: 'WITHDRAWAL', amount: '25' }),
    row({ kind: 'BILL_PAYMENT', biller_code: 'EVN', amount: '50' }),
    row({ counterparty_user_id: user.id, amount: '900' }),
    row({ status: 'FAILED', amount: '500', failure_reason: 'INSUFFICIENT_FUNDS' }),
    row({ local_date: '2026-10-31', amount: '30' }),
  ];
  const service = new ReportService({
    query: async (sql) => (sql.includes('MAX(') ? [{ value: new Date('2026-11-02T08:00:00Z') }] : rows),
  });
  const result = await service.monthly(user, '2026-11');
  assert.equal(result.totalIn, 500);
  assert.equal(result.totalOut, 175);
  assert.equal(result.failedCount, 1);
  assert.equal(result.daily.length, 30);
  assert.deepEqual(result.previousMonth, { totalIn: 0, totalOut: 30 });
  assert.deepEqual(result.outBreakdown.billPayments, [{ billerCode: 'EVN', count: 1, amount: 50 }]);
});
test('account monthly counts self transfer only for the account side and ownership scope remains in SQL', async () => {
  const queries = [];
  const service = new ReportService({
    query: async (sql, params) => {
      queries.push({ sql, params });
      return sql.includes('MAX(') ? [{ value: null }] : [row({ counterparty_user_id: user.id })];
    },
  });
  const result = await service.monthly(user, '2026-11', accountId);
  assert.equal(result.totalOut, 100);
  assert.equal(result.totalIn, 0);
  assert.match(queries[0].sql, /user_id=\$1::uuid AND account_id=\$4::uuid/);
  assert.match(queries[0].sql, /counterparty_user_id=\$1::uuid AND counterparty_account_id=\$4::uuid/);
});
test('exports reject unknown ownership and totals exclude FAILED', async () => {
  let service = new ReportService({ query: async () => [] });
  await assert.rejects(
    service.transactions(user, accountId, '2026-11-01', '2026-11-03'),
    (error) => error.getStatus() === 404 && error.body.code === 'ACCOUNT_NOT_FOUND',
  );
  service = new ReportService({
    query: async (sql) =>
      sql.includes('COALESCE')
        ? [{ number: '1000000001' }]
        : sql.includes('MAX(')
          ? [{ value: null }]
          : [row(), row({ status: 'FAILED' })],
  });
  const report = await service.transactions(user, accountId, '2026-11-01', '2026-11-03');
  assert.equal(report.rows.length, 2);
  assert.deepEqual(report.totals, { in: 0, out: 100 });
  assert.equal(report.ownerName, 'Nguyễn Văn An');
});
test('Vietnam midnight and inclusive leap-year range, CSV BOM and escaping', () => {
  assert.equal(localDate(new Date('2026-11-01T17:00:00Z')), '2026-11-02');
  dateRange('2024-01-01', '2024-12-31');
  assert.throws(
    () => dateRange('2024-01-01', '2025-01-01'),
    (error) => error.body.code === 'LIMIT_EXCEEDED',
  );
  assert.throws(() => dateRange('2026-02-30', '2026-03-01'));
  const file = csv([['Nguyễn, "An"', '=1+1']]);
  assert.equal(file.subarray(0, 3).toString('hex'), 'efbbbf');
  assert.ok(file.toString().includes('"Nguyễn, ""An"""'));
  assert.ok(file.toString().includes("'=1+1"));
});
test('malformed events fail validation while additive event fields are tolerated', () => {
  const e = {
    eventId: randomUUID(),
    type: 'account.deposited',
    occurredAt: '2026-11-01T17:00:00Z',
    userId: user.id,
    requestId: null,
    data: {
      cashOperationId: randomUUID(),
      accountId,
      accountNumber: '1000000001',
      amount: 500,
      staffId: randomUUID(),
      newField: 'compatible',
    },
  };
  const parsed = parseEvent(Buffer.from(JSON.stringify(e)), e.type);
  assert.equal(parsed.data.amount, 500);
  assert.throws(() => parseEvent(Buffer.from(JSON.stringify({ ...e, data: { ...e.data, amount: -1 } })), e.type));
  assert.throws(() => parseEvent(Buffer.from(JSON.stringify(e)), 'account.withdrawn'));
});
test('duplicate records do not stale summaries; new records mark correct VN day before committing', async () => {
  const statements = [];
  let duplicate = true;
  const recorder = new ActivityRecorder({
    transaction: async (callback) =>
      callback({
        query: async (sql, params) => {
          statements.push({ sql, params });
          return sql.startsWith('INSERT INTO activity_records') ? (duplicate ? [] : [{ id: 1 }]) : [];
        },
      }),
  });
  const event = {
    eventId: randomUUID(),
    type: 'account.deposited',
    occurredAt: '2026-11-01T17:00:00Z',
    userId: user.id,
    requestId: null,
    data: { cashOperationId: randomUUID(), accountId, accountNumber: '1000000001', amount: 500, staffId: randomUUID() },
  };
  assert.equal(await recorder.record(event), false);
  assert.equal(statements.length, 1);
  duplicate = false;
  assert.equal(await recorder.record(event), true);
  assert.equal(statements.length, 3);
  assert.equal(statements[2].params[0], '2026-11-02');
});
test('daily summaries aggregate reasons, failure ratio and seven day completed series', async () => {
  const groups = [
    { kind: 'TRANSFER', status: 'COMPLETED', failure_reason: null, biller_code: null, tx_count: 2, total_amount: 300 },
    {
      kind: 'BILL_PAYMENT',
      status: 'FAILED',
      failure_reason: 'BILL_PAID',
      biller_code: 'EVN',
      tx_count: 1,
      total_amount: 90,
    },
    { kind: 'DEPOSIT', status: 'COMPLETED', failure_reason: null, biller_code: null, tx_count: 1, total_amount: 200 },
  ];
  const service = new ReportService({
    transaction: async (isolation, fn) =>
      fn({
        query: async (sql) =>
          sql.includes('SELECT state')
            ? [{ state: 'FRESH' }]
            : sql.includes('FROM daily_summaries')
              ? groups
              : sql.includes('MAX(')
                ? [{ value: new Date('2026-10-30T10:00:00Z') }]
                : [{ date: '2026-10-30', count: '3', amount: '500' }],
      }),
  });
  const report = await service.daily('2026-10-30');
  assert.equal(report.source, 'SUMMARY');
  assert.equal(report.failureRate, 1 / 3);
  assert.deepEqual(report.failureReasons, [{ reason: 'BILL_PAID', count: 1 }]);
  assert.equal(report.last7Days.length, 7);
  assert.deepEqual(report.last7Days[6], { date: '2026-10-30', count: 3, amount: 500 });
});
test('PDF embeds Unicode font and exports Vietnamese owner without missing glyph errors', async () => {
  const { ReportController } = require('../dist/modules/reports/report.controller');
  const report = {
    accountId,
    accountNumber: '1000000001',
    ownerName: 'Nguyễn Văn An',
    from: '2026-11-01',
    to: '2026-11-03',
    dataAsOf: '2026-11-03T00:00:00Z',
    totals: { in: 100, out: 0 },
    rows: [
      {
        occurredAt: '2026-11-02T08:00:00Z',
        kind: 'DEPOSIT',
        direction: 'IN',
        counterparty: 'Nạp tại quầy',
        amount: 100,
        status: 'COMPLETED',
        failureReason: null,
        referenceId: randomUUID(),
      },
    ],
  };
  const controller = new ReportController({ transactions: async () => report });
  const headers = {};
  let output;
  await controller.transactions(
    user,
    { accountId, from: report.from, to: report.to, format: 'pdf' },
    { setHeader: (key, value) => (headers[key] = value), send: (body) => (output = body) },
  );
  assert.equal(headers['Content-Type'], 'application/pdf');
  assert.equal(output.subarray(0, 4).toString(), '%PDF');
  assert.ok(output.length > 5000);
  assert.ok(output.toString('latin1').includes('/FontFile2'));
});
test('health reports consumer outage separately from DB availability', async () => {
  const { HealthController } = require('../dist/modules/health/health.controller');
  let status;
  const controller = new HealthController({ query: async () => [1] }, { isUp: () => false });
  const result = await controller.check({
    status: (value) => {
      status = value;
    },
  });
  assert.equal(status, 503);
  assert.deepEqual(result, { status: 'error', checks: { db: 'up', mq: 'down' } });
});

test('PDF rejects over 5000 rows; CSV streams with one BOM and honors backpressure', async () => {
  const { EventEmitter } = require('node:events');
  const { ReportController } = require('../dist/modules/reports/report.controller');
  const report = {
    accountId,
    accountNumber: '1000000001',
    ownerName: 'Nguyễn Văn An',
    from: '2026-11-01',
    to: '2026-11-03',
    dataAsOf: null,
    totals: { in: 0, out: 0 },
    rows: Array(5001).fill({
      occurredAt: '2026-11-02T08:00:00Z',
      kind: 'TRANSFER',
      direction: 'OUT',
      counterparty: '1000000002',
      amount: 1000,
      status: 'FAILED',
      failureReason: 'INSUFFICIENT_FUNDS',
      referenceId: randomUUID(),
    }),
  };
  const controller = new ReportController({ transactions: async () => report });
  await assert.rejects(
    controller.transactions(user, { accountId, from: report.from, to: report.to, format: 'pdf' }, {}),
    (error) => error.getStatus() === 422 && error.body.code === 'LIMIT_EXCEEDED',
  );
  const res = new EventEmitter(),
    headers = {},
    chunks = [];
  let ended = false,
    writes = 0;
  res.setHeader = (key, value) => (headers[key] = value);
  res.write = (chunk) => {
    chunks.push(chunk);
    if (++writes === 2) {
      queueMicrotask(() => res.emit('drain'));
      return false;
    }
    return true;
  };
  res.end = () => {
    ended = true;
  };
  await controller.transactions(user, { accountId, from: report.from, to: report.to, format: 'csv' }, res);
  const output = Buffer.concat(chunks).toString('utf8');
  assert.equal(ended, true);
  assert.equal(headers['Content-Type'], 'text/csv; charset=utf-8');
  assert.equal(output[0], '\uFEFF');
  assert.equal(output.split('\uFEFF').length, 2);
  assert.ok(output.includes('Nguyễn Văn An'));
  for (const label of [
    'Báo cáo giao dịch', 'Tài khoản', 'Chủ tài khoản', 'Từ ngày', 'Đến ngày', 'Số liệu cập nhật đến',
    'Thời điểm', 'Loại', 'Chiều', 'Đối tác', 'Số tiền (VND)', 'Trạng thái', 'Lý do thất bại',
    'Mã tham chiếu', 'Tổng vào', 'Tổng ra',
  ]) assert.ok(output.includes(`"${label}"`), `Missing Vietnamese CSV label: ${label}`);
  assert.equal(res.listenerCount('drain'), 0);
  assert.equal(res.listenerCount('close'), 0);
  assert.ok(chunks.length > 5000);
});
