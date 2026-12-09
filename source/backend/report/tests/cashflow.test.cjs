const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { ValidationPipe } = require('@nestjs/common');
const { ReportService } = require('../dist/modules/reports/report.service');
const { ReportController } = require('../dist/modules/reports/report.controller');
const { CashflowQuery } = require('../dist/modules/reports/report.dto');
const { ROLES_KEY } = require('../dist/common/auth/user-context.guard');

const user = { id: randomUUID(), role: 'CUSTOMER', name: 'Nguyễn Văn An' };
const accountId = randomUUID();
const otherAccount = randomUUID();
const otherUser = randomUUID();
function row(patch = {}) {
  return {
    kind: 'TRANSFER', status: 'COMPLETED', amount: '100',
    user_id: user.id, account_id: accountId,
    counterparty_user_id: otherUser, counterparty_account_id: otherAccount,
    local_date: '2027-01-01',
    ...patch,
  };
}

test('cashflow totals and kind amounts exclude failures and own-account transfers, with contiguous zero days', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T17:00:00Z') });
  const records = [
    row(),
    row({ user_id: otherUser, counterparty_user_id: user.id, amount: '300' }),
    row({ kind: 'DEPOSIT', amount: '200', local_date: '2026-12-19' }),
    row({ kind: 'WITHDRAWAL', amount: '25' }),
    row({ kind: 'BILL_PAYMENT', amount: '50' }),
    row({ counterparty_user_id: user.id, amount: '900' }),
    row({ status: 'FAILED', amount: '500' }),
  ];
  const service = new ReportService({
    query: async (sql, params) => {
      if (sql.includes('MAX(')) return [{ value: '2026-12-31T17:00:00Z' }];
      assert.match(sql, /status='COMPLETED'/);
      assert.match(sql, /local_date BETWEEN \$2::date AND \$3::date/);
      assert.match(sql, /user_id=\$1::uuid/);
      assert.match(sql, /kind='TRANSFER' AND counterparty_user_id=\$1::uuid/);
      assert.deepEqual(params, [user.id, '2026-12-19', '2027-01-01']);
      return records.filter((record) => record.status === 'COMPLETED');
    },
  });
  const report = await service.cashflow(user);
  assert.deepEqual(Object.keys(report), ['days', 'from', 'to', 'dataAsOf', 'totals', 'byKind', 'series']);
  assert.equal(report.days, 14);
  assert.equal(report.from, '2026-12-19');
  assert.equal(report.to, '2027-01-01');
  assert.equal(report.dataAsOf, '2026-12-31T17:00:00.000Z');
  assert.deepEqual(report.totals, { inflow: 500, outflow: 175, net: 325, count: 5 });
  assert.deepEqual(report.byKind, { transferIn: 300, transferOut: 100, deposit: 200, withdrawal: 25, billPayment: 50 });
  assert.equal(report.series.length, 14);
  assert.deepEqual(report.series[0], { date: '2026-12-19', label: '19/12', inflow: 200, outflow: 0, net: 200, count: 1 });
  assert.deepEqual(report.series[13], { date: '2027-01-01', label: '01/01', inflow: 300, outflow: 175, net: 125, count: 4 });
  assert.deepEqual(report.series.slice(1, 13), Array.from({ length: 12 }, (_, index) => ({
    date: `2026-12-${index + 20}`, label: `${index + 20}/12`, inflow: 0, outflow: 0, net: 0, count: 0,
  })));
});

test('cashflow empty windows cross leap day and respect both sides of Vietnam midnight', async (t) => {
  for (const [now, from, to] of [
    ['2024-03-01T16:59:59Z', '2024-02-24', '2024-03-01'],
    ['2024-03-01T17:00:00Z', '2024-02-25', '2024-03-02'],
  ]) {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(now) });
    const service = new ReportService({ query: async (sql) => sql.includes('MAX(') ? [{ value: null }] : [] });
    const report = await service.cashflow(user, 7);
    assert.equal(report.days, 7);
    assert.equal(report.from, from);
    assert.equal(report.to, to);
    assert.equal(report.dataAsOf, null);
    assert.equal(report.series.length, 7);
    assert.ok(report.series.some((day) => day.date === '2024-02-29'));
    assert.ok(report.series.every((day) => day.inflow === 0 && day.outflow === 0 && day.net === 0 && day.count === 0));
    assert.deepEqual(report.totals, { inflow: 0, outflow: 0, net: 0, count: 0 });
    assert.deepEqual(report.byKind, { transferIn: 0, transferOut: 0, deposit: 0, withdrawal: 0, billPayment: 0 });
    t.mock.timers.reset();
  }
});

test('account cashflow checks ownership and counts each own-account transfer only on the selected side', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T17:00:00Z') });
  const service = new ReportService({
    query: async (sql, params) => {
      if (sql.startsWith('SELECT 1')) {
        assert.match(sql, /account_id=\$2::uuid AND user_id=\$1::uuid/);
        assert.match(sql, /counterparty_account_id=\$2::uuid AND counterparty_user_id=\$1::uuid/);
        assert.deepEqual(params, [user.id, accountId]);
        return [{ exists: 1 }];
      }
      if (sql.includes('MAX(')) return [{ value: null }];
      assert.match(sql, /user_id=\$1::uuid AND account_id=\$4::uuid/);
      assert.match(sql, /counterparty_user_id=\$1::uuid AND counterparty_account_id=\$4::uuid/);
      assert.deepEqual(params, [user.id, '2026-12-03', '2027-01-01', accountId]);
      return [
        row({ counterparty_user_id: user.id }),
        row({ account_id: otherAccount, counterparty_user_id: user.id, counterparty_account_id: accountId, amount: '250' }),
      ];
    },
  });
  const report = await service.cashflow(user, 30, accountId);
  assert.equal(report.series.length, 30);
  assert.deepEqual(report.totals, { inflow: 250, outflow: 100, net: 150, count: 2 });
  assert.deepEqual(report.byKind, { transferIn: 250, transferOut: 100, deposit: 0, withdrawal: 0, billPayment: 0 });
});

test('cashflow rejects an account without ownership evidence before querying activities', async () => {
  let queries = 0;
  const service = new ReportService({ query: async () => { queries++; return []; } });
  await assert.rejects(service.cashflow(user, 14, accountId),
    (error) => error.getStatus() === 404 && error.body.code === 'ACCOUNT_NOT_FOUND');
  assert.equal(queries, 1);
});

test('cashflow query defaults and validates numeric days and UUID through the application validation pipe', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const metadata = { type: 'query', metatype: CashflowQuery };
  assert.equal((await pipe.transform({}, metadata)).days, 14);
  for (const days of ['7', '14', '30']) {
    const query = await pipe.transform({ days, accountId }, metadata);
    assert.equal(query.days, Number(days));
    assert.equal(query.accountId, accountId);
  }
  for (const days of ['6', '31', '7.5', 'abc', '', 'Infinity']) {
    await assert.rejects(pipe.transform({ days }, metadata), (error) => error.getStatus() === 400);
  }
  await assert.rejects(pipe.transform({ accountId: 'invalid' }, metadata), (error) => error.getStatus() === 400);
});

test('cashflow route requires CUSTOMER and forwards the validated query to its service', async () => {
  assert.equal(Reflect.getMetadata('path', ReportController.prototype.cashflow), 'cashflow');
  assert.deepEqual(Reflect.getMetadata(ROLES_KEY, ReportController.prototype.cashflow), ['CUSTOMER']);
  const controller = new ReportController({ cashflow: async (...args) => {
    assert.deepEqual(args, [user, 7, accountId]);
    return { days: 7 };
  } });
  assert.deepEqual(await controller.cashflow(user, { days: 7, accountId }), { days: 7 });
});
