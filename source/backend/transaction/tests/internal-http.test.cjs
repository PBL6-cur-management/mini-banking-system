const assert = require('node:assert/strict');
const { test } = require('node:test');
const http = require('node:http');
const net = require('node:net');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');

// Load the compiled, unmodified production clients without a database or a service stack.
for (const name of ['PORT', 'RABBITMQ_URL', 'ACCOUNT_URL', 'PAYMENT_URL', 'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
  process.env[name] ??= 'test';
}
const { config } = require('../dist/config');
const { AccountClient } = require('../dist/modules/clients/account.client');
const { PaymentClient } = require('../dist/modules/clients/payment.client');
const { postInternal, INTERNAL_CALL_TIMEOUT_MS } = require('../dist/modules/clients/internal-http');
const account = new AccountClient();
const payment = new PaymentClient();
const requestId = 'transport-correlation-123';
const transfer = { transactionId: 'transfer-id', fromAccountId: 'account-id', ownerId: 'owner-id', toAccountNumber: '1000000002', amount: 100, description: null };
const bill = { transactionId: 'payment-id', billerCode: 'EVN', billCode: 'bill-id', amount: 100 };
const clients = [
  { name: 'Account', urlKey: 'accountUrl', call: () => account.transfer(transfer, requestId) },
  { name: 'Payment', urlKey: 'paymentUrl', call: () => payment.pay(bill, requestId) },
];

async function serverFor(t, handler) {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : undefined;
}

function fastDeadline(t) {
  assert.equal(INTERNAL_CALL_TIMEOUT_MS, 5000);
  const original = global.setTimeout;
  let calls = 0;
  // Speed up only the production total deadline. No runtime API/environment override is added.
  t.mock.method(global, 'setTimeout', (fn, ms, ...args) => {
    if (ms === INTERNAL_CALL_TIMEOUT_MS) {
      calls += 1;
      ms = 100;
    }
    return original(fn, ms, ...args);
  });
  t.after(() => assert.ok(calls > 0, 'production five-second deadline must be used'));
}

function injectedRequestOptions(t, extra) {
  const original = http.request;
  t.mock.method(http, 'request', (url, options, ...args) => original(url, { ...options, ...extra }, ...args));
}

for (const client of clients) {
  test(`${client.name}: failed DNS is unreachable`, async (t) => {
    let code = 'ENOTFOUND';
    injectedRequestOptions(t, { lookup: (_host, _options, callback) => {
      process.nextTick(callback, Object.assign(new Error('not found'), { code }));
    } });
    config[client.urlKey] = 'http://peer.test';
    assert.deepEqual(await client.call(), { kind: 'unreachable', cause: 'ENOTFOUND' });
    code = 'EAI_AGAIN';
    assert.deepEqual(await client.call(), { kind: 'unreachable', cause: 'EAI_AGAIN' });
  });

  test(`${client.name}: deadline during DNS is unreachable and late DNS cannot send the request`, async (t) => {
    fastDeadline(t);
    let requests = 0;
    let lookupCallback;
    let lookupOptions;
    const { server } = await serverFor(t, (_req, res) => { requests += 1; res.end('{}'); });
    injectedRequestOptions(t, { lookup: (_host, options, callback) => {
      lookupOptions = options;
      lookupCallback = callback;
    } });
    config[client.urlKey] = `http://peer.test:${server.address().port}`;
    assert.deepEqual(await client.call(), { kind: 'unreachable', cause: 'timeout' });
    assert.equal(typeof lookupCallback, 'function');
    if (lookupOptions.all) lookupCallback(null, [{ address: '127.0.0.1', family: 4 }]);
    else lookupCallback(null, '127.0.0.1', 4);
    await sleep(30);
    assert.equal(requests, 0, 'destroyed request must not dispatch after compensation becomes safe');
  });

  test(`${client.name}: refused connection is unreachable`, async (t) => {
    const { server, url } = await serverFor(t, () => assert.fail('closed server received request'));
    await new Promise((resolve) => server.close(resolve));
    config[client.urlKey] = url;
    assert.deepEqual(await client.call(), { kind: 'unreachable', cause: 'ECONNREFUSED' });
  });

  test(`${client.name}: executed request with delayed response stays uncertain`, async (t) => {
    fastDeadline(t);
    let executed = 0;
    const { url } = await serverFor(t, async (req, _res) => {
      const body = await readBody(req);
      assert.ok(body.transactionId);
      executed += 1; // Simulate a committed operation; the response is lost/delayed.
    });
    config[client.urlKey] = url;
    assert.deepEqual(await client.call(), { kind: 'uncertain', cause: 'timeout' });
    assert.equal(executed, 1, 'never compensate an operation that the peer already executed');
  });

  test(`${client.name}: connection loss after dispatch stays uncertain`, async (t) => {
    let executed = 0;
    const { url } = await serverFor(t, async (req) => {
      await readBody(req);
      executed += 1;
      req.socket.destroy();
    });
    config[client.urlKey] = url;
    const result = await client.call();
    assert.equal(result.kind, 'uncertain');
    assert.equal(executed, 1);
  });

  test(`${client.name}: definitive 4xx retains status and application code`, async (t) => {
    const { url } = await serverFor(t, (req, res) => {
      req.resume();
      res.writeHead(409, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 'IDEMPOTENCY_CONFLICT' }));
    });
    config[client.urlKey] = url;
    assert.deepEqual(await client.call(), { kind: 'rejected', status: 409, code: 'IDEMPOTENCY_CONFLICT' });
  });

  test(`${client.name}: 5xx and INTERNAL_ERROR remain uncertain`, async (t) => {
    let status = 503;
    const { url } = await serverFor(t, (req, res) => {
      req.resume();
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 'INTERNAL_ERROR' }));
    });
    config[client.urlKey] = url;
    assert.deepEqual(await client.call(), { kind: 'uncertain', cause: 'http 503' });
    status = 409;
    assert.deepEqual(await client.call(), { kind: 'uncertain', cause: 'http 409 INTERNAL_ERROR' });
  });
}

test('deadline before socket assignment is unreachable; a late connection cannot dispatch', async (t) => {
  fastDeadline(t);
  let requests = 0;
  let connect;
  const { server, url } = await serverFor(t, (_req, res) => { requests += 1; res.end('{}'); });
  const agent = new http.Agent();
  agent.createConnection = (_options, callback) => { connect = callback; };
  t.after(() => agent.destroy());
  injectedRequestOptions(t, { agent });
  const result = await postInternal(url, '/internal/payments', bill, null);
  assert.deepEqual(result, { kind: 'unreachable', cause: 'timeout' });
  const socket = net.connect({ host: '127.0.0.1', port: server.address().port });
  await once(socket, 'connect');
  connect(null, socket);
  await sleep(30);
  assert.equal(requests, 0);
  assert.equal(socket.destroyed, true);
});

test('all client routes preserve JSON, transaction identity and correlation on fresh sockets', async (t) => {
  const sockets = new Set();
  const { url } = await serverFor(t, async (req, res) => {
    sockets.add(req.socket);
    const body = await readBody(req);
    assert.equal(req.method, 'POST');
    assert.equal(req.headers['content-type'], 'application/json');
    assert.equal(req.headers['x-request-id'], requestId);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ path: req.url, body: body ?? null, name: 'Nguyễn Văn An' }));
  });
  config.accountUrl = config.paymentUrl = url;
  const hold = { transactionId: 'hold-id', accountId: 'account-id', ownerId: 'owner-id', amount: 100, description: 'bill' };
  const cases = [
    [() => account.transfer(transfer, requestId), '/internal/transfers', transfer],
    [() => account.createHold(hold, requestId), '/internal/holds', hold],
    [() => account.capture('hold-id', requestId), '/internal/holds/hold-id/capture', null],
    [() => account.release('hold-id', requestId), '/internal/holds/hold-id/release', null],
    [() => payment.pay(bill, requestId), '/internal/payments', bill],
    [() => payment.resolve('payment-id', requestId), '/internal/payments/payment-id/resolve', null],
  ];
  for (const [call, path, body] of cases) {
    assert.deepEqual(await call(), { kind: 'ok', body: { path, body, name: 'Nguyễn Văn An' } });
  }
  assert.equal(sockets.size, cases.length, 'no stale pooled socket can obscure pre-connect classification');
});

test('malformed successful JSON stays uncertain and malformed rejection retains UNKNOWN mapping', async (t) => {
  let status = 201;
  const { url } = await serverFor(t, (req, res) => {
    req.resume();
    assert.equal(req.headers['x-request-id'], undefined);
    res.writeHead(status);
    res.end('not json');
  });
  assert.deepEqual(await postInternal(url, '/', {}, null), { kind: 'uncertain', cause: 'invalid JSON response' });
  status = 400;
  assert.deepEqual(await postInternal(url, '/', {}, null), { kind: 'rejected', status: 400, code: 'UNKNOWN' });
});

test('deadline includes a response body that never finishes', async (t) => {
  fastDeadline(t);
  const { url } = await serverFor(t, (req, res) => {
    req.resume();
    res.writeHead(200, { 'content-type': 'application/json' });
    res.write('{"transactionId":');
  });
  assert.deepEqual(await postInternal(url, '/', bill, null), { kind: 'uncertain', cause: 'timeout' });
});

test('truncated response after execution stays uncertain', async (t) => {
  const { url } = await serverFor(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': 1000 });
    res.write('{"status":"SUCCEEDED"');
    res.flushHeaders();
    setImmediate(() => res.destroy());
  });
  assert.equal((await postInternal(url, '/', bill, null)).kind, 'uncertain');
});

test('redirect after execution stays uncertain and never resends the POST', async (t) => {
  let executed = 0;
  const { url } = await serverFor(t, async (req, res) => {
    await readBody(req);
    executed += 1;
    res.writeHead(307, { location: '/another-payment' });
    res.end();
  });
  assert.deepEqual(await postInternal(url, '/', bill, null), { kind: 'uncertain', cause: 'http 307' });
  assert.equal(executed, 1);
});
