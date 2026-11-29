// Run against a disposable PostgreSQL database named payment_test_* after npm run build.
// PORT/DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD must be supplied by the caller.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { DataSource } = require('typeorm');

if (!process.env.DB_NAME?.startsWith('payment_test_')) throw new Error('Use a disposable payment_test_* database');
require('../dist/common/int8');
const { AppModule } = require('../dist/app.module');
const { HttpErrorFilter } = require('../dist/common/http-error.filter');
const { toValidationError } = require('../dist/common/validation-error.factory');

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: toValidationError,
    }),
  );
  app.useGlobalFilters(new HttpErrorFilter());
  await app.listen(0, '0.0.0.0');
  const base = await app.getUrl();
  const db = app.get(DataSource);
  const user = randomUUID();
  const headers = { 'x-user-id': user, 'x-user-role': 'CUSTOMER' };
  const call = async (method, path, body, auth = headers) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: response.status === 204 ? null : await response.json() };
  };
  const pay = (transactionId, billCode, amount) =>
    call('POST', '/internal/payments', { transactionId, billerCode: 'EVN', billCode, amount });
  try {
    assert.equal((await call('GET', '/billers', undefined, {})).status, 401);
    assert.equal((await call('GET', '/billers', undefined, { ...headers, 'x-user-role': 'STAFF' })).body.length, 3);
    assert.equal(
      (
        await call('GET', '/bills?billerCode=EVN&customerCode=PE0100123', undefined, {
          ...headers,
          'x-user-role': 'STAFF',
        })
      ).status,
      403,
    );
    const lookup = await call('GET', '/bills?billerCode=EVN&customerCode=PE0100123');
    assert.equal(lookup.body.bills[0].status, 'UNPAID');
    assert.equal(typeof lookup.body.bills[0].amount, 'number');
    assert.equal(lookup.body.bills[1].paidAt, '2026-10-20T03:00:00.000Z');
    assert.equal((await call('GET', '/bills?billerCode=EVN&customerCode=missing')).body.code, 'BILL_NOT_FOUND');
    assert.equal((await pay('invalid', 'EVN2611001', 450000)).status, 400);
    assert.equal((await pay(randomUUID(), 'EVN2611001', '450000')).status, 400);

    // Persist every business failure, and replay it even if the new request differs.
    for (const [code, amount, reason, status] of [
      ['missing', 1000, 'BILL_NOT_FOUND', 404],
      ['EVN2610001', 412000, 'BILL_ALREADY_PAID', 422],
      ['EVN2611001', 1, 'AMOUNT_MISMATCH', 422],
      ['EVN2611901', 300000, 'PAYMENT_DECLINED', 422],
    ]) {
      const id = randomUUID();
      const result = await pay(id, code, amount);
      assert.equal(result.status, status);
      assert.equal(result.body.code, reason);
      assert.equal((await pay(id, 'EVN2611001', 450000)).body.code, reason);
      const resolved = await call('POST', `/internal/payments/${id}/resolve`);
      assert.equal(resolved.body.status, 'DECLINED');
      assert.equal(resolved.body.reason, reason);
    }

    const sameBill = await Promise.all([
      pay(randomUUID(), 'EVN2611001', 450000),
      pay(randomUUID(), 'EVN2611001', 450000),
    ]);
    assert.deepEqual(sameBill.map((r) => r.status).sort(), [200, 422]);
    assert.equal(sameBill.find((r) => r.status === 422).body.code, 'BILL_ALREADY_PAID');
    const winner = sameBill.find((r) => r.status === 200).body;
    assert.equal(winner.providerRef.length, 40);
    assert.deepEqual((await pay(winner.transactionId, 'missing', 1)).body, winner);
    assert.deepEqual((await call('POST', `/internal/payments/${winner.transactionId}/resolve`)).body, winner);

    const sentinel = randomUUID();
    const resolves = await Promise.all(
      Array.from({ length: 5 }, () => call('POST', `/internal/payments/${sentinel}/resolve`)),
    );
    assert.ok(resolves.every((r) => r.body.status === 'CANCELLED'));
    assert.equal((await pay(sentinel, 'EVN2611902', 250000)).body.code, 'TIMEOUT_CANCELLED');

    // Cancellation while the provider is sleeping must win without marking the bill PAID.
    const slowId = randomUUID();
    const started = Date.now();
    const slow = pay(slowId, 'EVN2611902', 250000);
    await delay(500);
    assert.equal((await call('POST', `/internal/payments/${slowId}/resolve`)).body.status, 'CANCELLED');
    assert.equal((await slow).body.code, 'TIMEOUT_CANCELLED');
    assert.ok(Date.now() - started >= 9500);
    assert.equal((await call('GET', '/bills?billerCode=EVN&customerCode=SLOW001')).body.bills[0].status, 'UNPAID');
    const successfulSlow = await pay(randomUUID(), 'EVN2611902', 250000);
    assert.equal(successfulSlow.body.status, 'SUCCEEDED');

    // Same transaction against different bills must commit exactly one provider result.
    const sharedId = randomUUID();
    const duplicate = await Promise.all([
      call('POST', '/internal/payments', {
        transactionId: sharedId,
        billerCode: 'WATER',
        billCode: 'WAT2611001',
        amount: 120000,
      }),
      call('POST', '/internal/payments', {
        transactionId: sharedId,
        billerCode: 'VNPT',
        billCode: 'VNP2611001',
        amount: 220000,
      }),
    ]);
    assert.equal(duplicate[0].status, 200);
    assert.deepEqual(duplicate[0].body, duplicate[1].body);
    const [{ count }] = await db.query(
      "SELECT count(*) FROM bills WHERE biller_code IN ('WATER', 'VNPT') AND status = 'PAID'",
    );
    assert.equal(count, 1);

    const create = { billerCode: 'EVN', customerCode: 'PE0100123', nickname: 'Điện nhà' };
    const saved = await call('POST', '/saved-bills', create);
    assert.equal(saved.status, 201);
    assert.equal(saved.body.unpaidCount, 0);
    assert.equal((await call('POST', '/saved-bills', create)).body.code, 'ALREADY_EXISTS');
    assert.equal(
      (await call('POST', '/saved-bills', { ...create, customerCode: 'missing' })).body.code,
      'BILL_NOT_FOUND',
    );
    assert.equal((await call('POST', '/saved-bills', { ...create, nickname: '  ' })).status, 400);
    assert.equal(
      (await call('DELETE', `/saved-bills/${saved.body.id}`, undefined, { ...headers, 'x-user-id': randomUUID() }))
        .status,
      404,
    );
    assert.equal((await call('DELETE', `/saved-bills/${saved.body.id}`)).status, 204);
    for (let i = 0; i < 12; i++)
      await db.query(
        `INSERT INTO bills(biller_code, bill_code, customer_code, customer_name, period, amount)
      VALUES ('EVN', $1, $2, 'Test', '2026-11', 1000)`,
        [`TEST${i}`, `TEST${i}`],
      );
    const additions = await Promise.all(
      Array.from({ length: 12 }, (_, i) => call('POST', '/saved-bills', { ...create, customerCode: `TEST${i}` })),
    );
    assert.equal(additions.filter((r) => r.status === 201).length, 10);
    assert.equal(additions.filter((r) => r.body.code === 'LIMIT_EXCEEDED').length, 2);
    assert.equal((await call('GET', '/saved-bills')).body.length, 10);
    console.log(
      'PASS: payment HTTP validation, roles, lookup, seeds, all declines/replays, payment races, slow provider/cancellation, ownership and saved-bill concurrency limit',
    );
  } finally {
    await app.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
