const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const ts = require('typescript');

// Exercise real gateway logic with Nest decorators and proxy I/O isolated.
// These unit tests do not replace the Nest build or HTTP integration checks.
const root = path.resolve(__dirname, '../src');
const cache = new Map();
const pending = [];
const decorator = () => () => {};
class HttpException extends Error {
  constructor(body, status) { super(body.message); this.body = body; this.status = status; }
  getStatus() { return this.status; }
}
const common = {
  Injectable: decorator, Controller: decorator, UseGuards: decorator,
  Get: decorator, Post: decorator, HttpCode: decorator, Req: decorator, Param: decorator,
  HttpException,
  HttpStatus: { OK: 200, BAD_REQUEST: 400, UNAUTHORIZED: 401, FORBIDDEN: 403, NOT_FOUND: 404, SERVICE_UNAVAILABLE: 503 },
  Logger: class { warn() {} },
};

function load(file) {
  const filename = path.resolve(root, file);
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
      experimentalDecorators: true, emitDecoratorMetadata: true,
    },
  });
  const localRequire = (name) => {
    if (name === '@nestjs/common') return common;
    if (name === '@nestjs/jwt') return { JwtService: class {} };
    if (name === 'http-proxy-middleware') {
      return { createProxyMiddleware: (options) => (req, res) => pending.push({ options, req, res }) };
    }
    if (name.startsWith('.')) return load(path.resolve(path.dirname(filename), `${name}.ts`));
    return require(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${output.outputText}\n})`, { filename })(localRequire, module, module.exports);
  return module.exports;
}

Object.assign(process.env, {
  PORT: '3000', CORS_ORIGINS: 'http://localhost', JWT_SECRET: 'test-secret',
  IDENTITY_URL: 'http://identity:3000', ACCOUNT_URL: 'http://account:3000',
  TRANSACTION_URL: 'http://transaction:3000', PAYMENT_URL: 'http://payment:3000', REPORT_URL: 'http://report:3000',
});
delete process.env.RABBITMQ_MGMT_URL;
delete process.env.RABBITMQ_USER;
delete process.env.RABBITMQ_PASS;
const { config } = load('config.ts');
const { CircuitBreakerService, SERVICE_KEYS } = load('features/ops/circuit-breaker.service.ts');
const { ProxyService } = load('features/proxy/proxy.service.ts');
const { OpsService } = load('features/ops/ops.service.ts');
const { OpsController } = load('features/ops/ops.controller.ts');
const { DashboardService } = load('features/dashboard/dashboard.service.ts');
const { JwtAuthGuard } = load('common/auth/jwt-auth.guard.ts');
const { setRequestUser } = load('common/auth/request-user.ts');
const customer = { id: 'c', role: 'CUSTOMER', name: 'Customer' };
const staff = { id: 's', role: 'STAFF', name: 'Staff' };

function clock(t) {
  let now = 1_700_000_000_000;
  t.mock.method(Date, 'now', () => now);
  return { advance: (ms) => { now += ms; }, now: () => now };
}
function open(breaker) {
  for (let i = 0; i < 5; i++) breaker.recordFailure('report', 'offline');
}
function forward(proxy, url = '/api/reports/monthly') {
  const req = { path: url, originalUrl: url, url, method: 'GET', header: (name) => name === 'x-request-id' ? 'test-request' : undefined };
  const res = {
    headers: {}, headersSent: false, writeHead() {},
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
  proxy.forward(req, res, () => {});
  return { req, res };
}
function settle(statusCode) {
  const request = pending.shift();
  assert.ok(request);
  request.options.on.proxyRes({ statusCode }, request.req, request.res);
  return request;
}

test('RabbitMQ settings default without new environment variables', () => {
  assert.equal(config.rabbitmqMgmtUrl, 'http://rabbitmq:15672');
  assert.equal(config.rabbitmqUser, 'minibank');
  assert.equal(config.rabbitmqPass, 'minibank_pass');
});

test('five failures open only the affected service and snapshots are detached', (t) => {
  const time = clock(t);
  const breaker = new CircuitBreakerService();
  for (let i = 0; i < 4; i++) {
    breaker.recordFailure('report', 'offline');
    assert.equal(breaker.canRequest('report'), true);
  }
  breaker.recordFailure('report', 'offline');
  assert.equal(breaker.canRequest('report'), false);
  assert.equal(breaker.getSnapshot('report').consecutiveFailures, 5);
  assert.equal(breaker.getSnapshot('report').nextProbeAt, new Date(time.now() + 10000).toISOString());
  assert.equal(breaker.canRequest('account'), true);
  const snapshot = breaker.getSnapshot('report');
  snapshot.state = 'CLOSED';
  assert.equal(breaker.getSnapshot('report').state, 'OPEN');
});

test('cooldown admits one probe and successful probe clears all failure fields', (t) => {
  const time = clock(t);
  const breaker = new CircuitBreakerService();
  open(breaker);
  time.advance(9999);
  assert.equal(breaker.canRequest('report'), false);
  time.advance(1);
  assert.equal(breaker.canRequest('report'), true);
  assert.equal(breaker.getSnapshot('report').state, 'HALF_OPEN');
  assert.equal(breaker.canRequest('report'), false);
  breaker.recordSuccess('report');
  assert.deepEqual(breaker.getSnapshot('report'), {
    state: 'CLOSED', consecutiveFailures: 0, openedAt: null, nextProbeAt: null, lastError: null,
  });
});

test('failed recovery probe starts another full ten-second cooldown', (t) => {
  const time = clock(t);
  const breaker = new CircuitBreakerService();
  open(breaker);
  time.advance(10000);
  assert.equal(breaker.canRequest('report'), true);
  breaker.recordFailure('report', 'timeout');
  assert.equal(breaker.getSnapshot('report').openedAt, new Date(time.now()).toISOString());
  time.advance(9999);
  assert.equal(breaker.canRequest('report'), false);
  time.advance(1);
  assert.equal(breaker.canRequest('report'), true);
});

test('late OPEN results preserve cooldown; reset and target lookup work', (t) => {
  const time = clock(t);
  const breaker = new CircuitBreakerService();
  open(breaker);
  const before = breaker.getSnapshot('report');
  time.advance(100);
  breaker.recordSuccess('report');
  breaker.recordFailure('report', 'late');
  assert.deepEqual(breaker.getSnapshot('report'), before);
  breaker.reset('report');
  assert.equal(breaker.canRequest('report'), true);
  assert.equal(breaker.serviceKeyForTarget('http://report:3000/'), 'report');
  assert.equal(breaker.serviceKeyForTarget('http://unknown:3000'), null);
});

test('proxy 4xx responses reset consecutive failures and never open the circuit', () => {
  const breaker = new CircuitBreakerService();
  const proxy = new ProxyService(breaker);
  for (let i = 0; i < 4; i++) { forward(proxy); settle(503); }
  assert.equal(breaker.getSnapshot('report').consecutiveFailures, 4);
  forward(proxy); settle(400);
  assert.equal(breaker.getSnapshot('report').consecutiveFailures, 0);
  for (let i = 0; i < 10; i++) { forward(proxy); settle(404); }
  assert.equal(breaker.getSnapshot('report').state, 'CLOSED');
});

test('proxy open fast-fail preserves exact payload and Retry-After: 10', () => {
  const breaker = new CircuitBreakerService();
  const proxy = new ProxyService(breaker);
  for (let i = 0; i < 5; i++) { forward(proxy); settle(500); }
  const { res } = forward(proxy);
  assert.equal(pending.length, 0);
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['Retry-After'], '10');
  assert.deepEqual(res.body, {
    code: 'SERVICE_UNAVAILABLE', message: 'Upstream service unavailable (circuit open)', requestId: 'test-request',
  });
});

test('transport errors preserve the 503 shape, set Retry-After: 5 and count once', () => {
  const breaker = new CircuitBreakerService();
  const proxy = new ProxyService(breaker);
  const { res } = forward(proxy);
  const request = pending.shift();
  request.options.on.error(new Error('ECONNREFUSED'), request.req, request.res);
  request.options.on.error(new Error('duplicate event'), request.req, request.res);
  assert.equal(breaker.getSnapshot('report').consecutiveFailures, 1);
  assert.equal(breaker.getSnapshot('report').lastError, 'ECONNREFUSED');
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['Retry-After'], '5');
  assert.deepEqual(res.body, {
    code: 'SERVICE_UNAVAILABLE', message: 'Upstream service unavailable', requestId: 'test-request',
  });
});

test('only the admitted probe can settle HALF_OPEN, including successful 4xx', (t) => {
  const time = clock(t);
  const breaker = new CircuitBreakerService();
  const proxy = new ProxyService(breaker);
  forward(proxy);
  const old = pending.shift();
  for (let i = 0; i < 5; i++) { forward(proxy); settle(500); }
  time.advance(10000);
  forward(proxy);
  assert.equal(forward(proxy).res.statusCode, 503);
  old.options.on.proxyRes({ statusCode: 200 }, old.req, old.res);
  assert.equal(breaker.getSnapshot('report').state, 'HALF_OPEN');
  settle(400);
  assert.equal(breaker.getSnapshot('report').state, 'CLOSED');
});

test('JWT guard rejects missing credentials on ops routes', () => {
  const req = { path: '/api/ops/health-matrix', method: 'GET', header: () => undefined };
  const context = { switchToHttp: () => ({ getRequest: () => req }) };
  assert.throws(() => new JwtAuthGuard({}).canActivate(context), (error) => error.getStatus() === 401 && error.body.code === 'UNAUTHORIZED');
});

test('staff access and reset validation use existing 403/400 error codes', async () => {
  const breaker = new CircuitBreakerService();
  const controller = new OpsController({ healthMatrix: async (requestId) => ({ requestId }) }, breaker);
  const req = { header: () => 'ops-id' };
  setRequestUser(req, customer);
  assert.throws(() => controller.healthMatrix(req), (error) => error.getStatus() === 403 && error.body.code === 'FORBIDDEN');
  assert.throws(() => controller.reset(req, 'report'), (error) => error.getStatus() === 403);
  setRequestUser(req, staff);
  assert.throws(() => controller.reset(req, 'invalid'), (error) => error.getStatus() === 400 && error.body.code === 'VALIDATION_ERROR');
  open(breaker);
  assert.equal(controller.reset(req, 'report').breakerState, 'CLOSED');
  assert.equal(breaker.getSnapshot('report').state, 'CLOSED');
  assert.deepEqual(await controller.healthMatrix(req), { requestId: 'ops-id' });
});

test('health starts six parallel checks, uses basic auth and preserves breaker state', async (t) => {
  const breaker = new CircuitBreakerService();
  open(breaker);
  const calls = [];
  const resolvers = [];
  t.mock.method(global, 'fetch', (url, options) => {
    calls.push({ url, options });
    return new Promise((resolve) => resolvers.push(() => resolve({
      ok: true, body: { cancel: async () => {} },
      json: async () => ({ messages: 7, messages_ready: 4, messages_unacknowledged: 3, consumers: 2 }),
    })));
  });
  const matrixPromise = new OpsService(breaker).healthMatrix('matrix-id');
  assert.equal(calls.length, 6);
  resolvers.forEach((resolve) => resolve());
  const matrix = await matrixPromise;
  assert.equal(matrix.requestId, 'matrix-id');
  assert.equal(matrix.gateway.status, 'UP');
  assert.deepEqual(matrix.services.map((service) => service.service), [...SERVICE_KEYS]);
  assert.ok(matrix.services.every((service) => service.status === 'UP' && service.latencyMs >= 0));
  assert.equal(matrix.services[4].breakerState, 'OPEN');
  assert.equal(breaker.getSnapshot('report').state, 'OPEN');
  assert.equal(calls[5].url, 'http://rabbitmq:15672/api/queues/%2F/report.events');
  assert.equal(calls[5].options.headers.authorization, `Basic ${Buffer.from('minibank:minibank_pass').toString('base64')}`);
  assert.deepEqual({ ...matrix.rabbitmq, latencyMs: 0 }, {
    status: 'UP', queue: 'report.events', messages: 7, messagesReady: 4, messagesUnacknowledged: 3, consumers: 2, latencyMs: 0,
  });
});

test('health timeouts produce complete DOWN records and use 2500ms deadlines', async (t) => {
  const deadlines = [];
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', (ms) => { deadlines.push(ms); return timeout(ms); });
  t.mock.method(global, 'fetch', async () => { throw new Error('timeout'); });
  const matrix = await new OpsService(new CircuitBreakerService()).healthMatrix(null);
  assert.deepEqual(deadlines, [2500, 2500, 2500, 2500, 2500, 2500]);
  assert.ok(matrix.services.every((service) => service.status === 'DOWN'));
  assert.deepEqual({ ...matrix.rabbitmq, latencyMs: 0 }, {
    status: 'DOWN', queue: 'report.events', messages: 0, messagesReady: 0, messagesUnacknowledged: 0, consumers: 0, latencyMs: 0,
  });
});

test('dashboard still degrades gracefully when report is stopped', async () => {
  const upstream = { getJson: async (url) => {
    if (url.includes('report:')) throw new Error('offline');
    return url.includes('account:') ? [] : { items: [] };
  } };
  const result = await new DashboardService(upstream).build(customer, 'dashboard-id');
  assert.equal(result.monthSummary, null);
  assert.deepEqual(result.degraded, ['report']);
  assert.deepEqual(result.accounts, []);
  assert.deepEqual(result.recentTransactions, []);
});

test('dashboard account failure includes requestId in its 503 ApiError payload', async () => {
  const upstream = { getJson: async () => { throw new Error('offline'); } };
  await assert.rejects(new DashboardService(upstream).build(customer, 'dashboard-id'), (error) =>
    error.getStatus() === 503 && error.body.code === 'SERVICE_UNAVAILABLE'
    && error.body.message === 'Account service unavailable' && error.body.requestId === 'dashboard-id');
});
