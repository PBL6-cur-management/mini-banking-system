// Run only with a disposable account_test_* database and a built service.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');
const { DataSource } = require('typeorm');

if (!process.env.DB_NAME?.startsWith('account_test_')) throw new Error('Use a disposable account_test_* database');
// Keep fixtures out of the real reporting queue; publisher failures are an
// intentional part of this isolated database test.
process.env.RABBITMQ_URL = 'amqp://127.0.0.1:1';
const { AppModule } = require('../dist/app.module');
const { HttpErrorFilter } = require('../dist/common/http-error.filter');
const { toValidationError } = require('../dist/common/validation-error.factory');

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true,
    transform: true, exceptionFactory: toValidationError }));
  app.useGlobalFilters(new HttpErrorFilter());
  await app.listen(0, '0.0.0.0');
  const base = await app.getUrl();
  const db = app.get(DataSource);
  const owner = randomUUID();
  const customer = { 'x-user-id': owner, 'x-user-role': 'CUSTOMER', 'x-user-name': encodeURIComponent('Khách kiểm thử') };
  const staff = { 'x-user-id': randomUUID(), 'x-user-role': 'STAFF' };
  async function call(path, body, headers = customer) {
    const response = await fetch(base + path, { method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function open() { const r = await call('/accounts', {}); assert.equal(r.status, 201); return r.body; }
  async function deposit(account) {
    const r = await call('/accounts/deposits', { accountNumber: account.accountNumber, amount: 1000 },
      { ...staff, 'Idempotency-Key': randomUUID() });
    assert.equal(r.status, 201);
  }
  try {
    const source = await open(), target = await open();
    await deposit(source);
    const id = randomUUID();
    const request = { transactionId: id, fromAccountId: source.id, ownerId: owner,
      toAccountNumber: target.accountNumber, amount: 1000, description: 'Retry race regression' };
    const results = await Promise.all(Array.from({ length: 20 }, () => call('/internal/transfers', request, {})));
    assert.ok(results.every(r => r.status === 200), JSON.stringify(results));
    assert.ok(results.every(r => r.body.transactionId === id));
    const balances = await db.query('SELECT id,balance::text FROM accounts WHERE id IN ($1,$2)', [source.id, target.id]);
    assert.equal(balances.find(r => r.id === source.id).balance, '0');
    assert.equal(balances.find(r => r.id === target.id).balance, '1000');
    const [entries] = await db.query('SELECT count(*)::int AS count FROM entries WHERE reference_id=$1', [id]);
    assert.equal(entries.count, 2);

    // A conditional withdrawal that waits behind a hold must explain the
    // post-lock balance, rather than the earlier account snapshot.
    for (let i = 0; i < 10; i++) {
      await deposit(source);
      const holdId = randomUUID();
      const results = await Promise.all([
        call('/internal/holds', { transactionId: holdId, accountId: source.id, ownerId: owner,
          amount: 1000, description: 'Hold vs withdrawal' }, {}),
        call('/accounts/withdrawals', { accountNumber: source.accountNumber, amount: 1000 },
          { ...staff, 'Idempotency-Key': randomUUID() }),
      ]);
      assert.equal(results.filter(r => r.status === 201).length, 1, JSON.stringify(results));
      const failed = results.find(r => r.status !== 201);
      assert.equal(failed.status, 422, JSON.stringify(results));
      assert.equal(failed.body.code, 'INSUFFICIENT_FUNDS');
      if (results[0].status === 201) {
        assert.equal((await call(`/internal/holds/${holdId}/release`, {}, {})).status, 200);
        const withdrawn = await call('/accounts/withdrawals', { accountNumber: source.accountNumber, amount: 1000 },
          { ...staff, 'Idempotency-Key': randomUUID() });
        assert.equal(withdrawn.status, 201);
      }
    }
    console.log('Account integration passed: 20 duplicate concurrent transfers, 10 hold/withdrawal races.');
  } finally { await app.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
