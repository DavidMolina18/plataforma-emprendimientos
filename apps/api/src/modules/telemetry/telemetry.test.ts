import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';

const businessId = 'a1234567-1234-4234-8234-123456789abc';
const inserts: unknown[] = [];
const legacyCalls: unknown[] = [];
let mainError: { message: string } | null = null;
let mainThrow = false;
let releaseMain: (() => void) | undefined;
let mainGate: Promise<void> | undefined;
let legacyMode = 'success';
let signal: AbortSignal | undefined;
let rejectLate: ((reason: Error) => void) | undefined;

const database = {
  from(table: string) {
    assert.equal(table, 'business_telemetry_events');
    return {
      async insert(payload: unknown) {
        inserts.push(payload);
        if (mainThrow) throw new Error('main transport failed');
        await mainGate;
        return { error: mainError };
      },
    };
  },
  rpc(name: string, args: unknown) {
    legacyCalls.push({ name, args });
    if (legacyMode === 'throw') throw new Error('legacy synchronous failure');
    return {
      abortSignal(value: AbortSignal) {
        signal = value;
        if (legacyMode === 'hang') return new Promise(() => {});
        if (legacyMode === 'late') return new Promise((_resolve, reject) => { rejectLate = reject; });
        if (legacyMode === 'reject') return Promise.reject(new Error('legacy rejected'));
        if (legacyMode === 'missing') return Promise.resolve({ data: null, error: { code: 'PGRST202' } });
        return Promise.resolve({ data: legacyMode !== 'false', error: null });
      },
    };
  },
};
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => database,
    getSupabaseAuthAdmin: () => { throw new Error('Public telemetry must not use auth'); },
  },
} as NodeModule;
const { telemetryRouter, telemetrySchema, recordTelemetry } =
  require('./telemetry.routes') as typeof import('./telemetry.routes');
const { validate } = require('../../middlewares/validate.middleware') as typeof import('../../middlewares/validate.middleware');
const { createClickLimiter } = require('../business/business.analytics') as typeof import('../business/business.analytics');
const app = express();
app.use(express.json());
// Isolate functional cases from a shared quota; exercise the production router separately.
app.post('/event', validate(telemetrySchema), recordTelemetry);
app.use('/api/v1/telemetry', telemetryRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

beforeEach(() => {
  inserts.length = 0;
  legacyCalls.length = 0;
  mainError = null;
  mainThrow = false;
  mainGate = undefined;
  releaseMain = undefined;
  legacyMode = 'success';
  signal = undefined;
  rejectLate = undefined;
});

async function send(body: unknown, path = '/event') {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
}

test('production public route accepts each event and only maps server-approved insert fields', async () => {
  for (const eventType of ['profile_view', 'qr_scan', 'whatsapp_click', 'directions_click']) {
    const response = await send({ businessId, eventType, count: 900, created_at: 'untrusted' }, '/api/v1/telemetry');
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { success: true });
    assert.deepEqual(inserts.at(-1), { business_id: businessId, event_type: eventType, source: 'web', metadata: {} });
  }
  assert.deepEqual(legacyCalls, [{ name: 'record_whatsapp_click', args: { target_business: businessId } }]);
});

test('source trimming including empty value, max40 and nested metadata preserve exact semantics', async () => {
  for (const source of ['  qr  ', '   ', 'x'.repeat(40)]) {
    const metadata = { nested: { valid: [1, null, true] }, note: 'contact' };
    assert.equal((await send({ businessId, eventType: 'profile_view', source, metadata })).status, 202);
    assert.deepEqual(inserts.at(-1), {
      business_id: businessId, event_type: 'profile_view', source: source.trim(), metadata,
    });
  }
});

test('reject invalid UUID, event, source and metadata before any DB call', async () => {
  const valid = { businessId, eventType: 'profile_view' };
  for (const body of [
    {}, null, [], { ...valid, businessId: 'bad' }, { ...valid, eventType: 'sale' },
    { ...valid, source: 'x'.repeat(41) }, { ...valid, source: null }, { ...valid, source: 7 },
    { ...valid, metadata: null }, { ...valid, metadata: [] }, { ...valid, metadata: 'bad' },
  ]) {
    const response = await send(body);
    assert.equal(response.status, 400);
    assert.equal((await response.json()).success, false);
  }
  assert.equal(inserts.length, 0);
  assert.equal(legacyCalls.length, 0);
});

test('durable main insert must settle successfully before response or legacy write', async () => {
  mainGate = new Promise<void>((resolve) => { releaseMain = resolve; });
  let completed = false;
  const pending = send({ businessId, eventType: 'whatsapp_click' }).then((response) => {
    completed = true;
    return response;
  });
  while (inserts.length === 0) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completed, false);
  assert.equal(legacyCalls.length, 0);
  releaseMain!();
  assert.equal((await pending).status, 202);
  assert.equal(legacyCalls.length, 1);
});

test('main error/transport throw returns ordinary failure and never attempts compatibility', async () => {
  mainError = { message: 'foreign key or persistence failure' };
  const rejected = await send({ businessId, eventType: 'whatsapp_click' });
  assert.equal(rejected.status, 500);
  assert.deepEqual(await rejected.json(), { success: false, error: mainError.message });
  mainThrow = true;
  const thrown = await send({ businessId, eventType: 'whatsapp_click' });
  assert.equal(thrown.status, 500);
  assert.equal((await thrown.json()).success, false);
  assert.equal(legacyCalls.length, 0);
});

test('optional legacy false/missing/rejected/synchronous failures never invalidate acceptance', async () => {
  for (const mode of ['false', 'missing', 'reject', 'throw']) {
    legacyMode = mode;
    const response = await send({ businessId, eventType: 'whatsapp_click' });
    assert.equal(response.status, 202);
    assert.deepEqual(await response.json(), { success: true });
  }
});

test('never-settling legacy transport is aborted at 250ms without hanging response', async () => {
  legacyMode = 'hang';
  const start = performance.now();
  const response = await send({ businessId, eventType: 'whatsapp_click' });
  const elapsed = performance.now() - start;
  assert.equal(response.status, 202);
  assert.ok(elapsed >= 230 && elapsed < 1500, `legacy wait took ${elapsed}ms`);
  assert.equal(signal?.aborted, true);
});

test('late legacy rejection after deadline is observed; fast completion clears deadline', async () => {
  legacyMode = 'late';
  assert.equal((await send({ businessId, eventType: 'whatsapp_click' })).status, 202);
  rejectLate!(new Error('rejected after response'));
  await new Promise((resolve) => setImmediate(resolve));
  legacyMode = 'success';
  assert.equal((await send({ businessId, eventType: 'whatsapp_click' })).status, 202);
  const completedSignal = signal;
  await new Promise((resolve) => setTimeout(resolve, 280));
  assert.equal(completedSignal?.aborted, false);
});

function invokeLimiter(limiter: ReturnType<typeof createClickLimiter>, ip: string, forwarded = '') {
  let failure: unknown;
  const headers: Record<string, string> = {};
  limiter({ socket: { remoteAddress: ip }, headers: { 'x-forwarded-for': forwarded } } as unknown as Request,
    { set(key: string, value: string) { headers[key] = value; } } as unknown as Response,
    (error) => { failure = error; });
  return { failure, headers };
}

test('sender quota uses socket IP not spoofed forwarded values; resets at expiry', () => {
  let now = 0;
  const limiter = createClickLimiter(() => now, { message: 'Too many telemetry requests' });
  for (let n = 0; n < 30; n++) assert.equal(invokeLimiter(limiter, 'socket', `spoof${n}`).failure, undefined);
  const denied = invokeLimiter(limiter, 'socket', 'new identity');
  assert.equal((denied.failure as Error).message, 'Too many telemetry requests');
  assert.equal(denied.headers['Retry-After'], '60');
  assert.equal(invokeLimiter(limiter, 'different').failure, undefined);
  now = 60_000;
  assert.equal(invokeLimiter(limiter, 'socket').failure, undefined);
});

test('global quota and bounded sender capacity fail closed; expired slots are reclaimed', () => {
  let now = 0;
  const global = createClickLimiter(() => now);
  for (let n = 0; n < 600; n++) assert.equal(invokeLimiter(global, `ip${n}`).failure, undefined);
  assert.ok(invokeLimiter(global, 'excess').failure);
  now = 60_000;
  assert.equal(invokeLimiter(global, 'excess').failure, undefined);
  // Lower only the injected cap: default 2,000 is unreachable before the 600/min quota.
  const bounded = createClickLimiter(() => now, { maxSenders: 2 });
  assert.equal(invokeLimiter(bounded, 'a').failure, undefined);
  assert.equal(invokeLimiter(bounded, 'b').failure, undefined);
  assert.ok(invokeLimiter(bounded, 'c').failure);
  assert.equal(invokeLimiter(bounded, 'a').failure, undefined);
  now += 60_000;
  assert.equal(invokeLimiter(bounded, 'c').failure, undefined);
});
