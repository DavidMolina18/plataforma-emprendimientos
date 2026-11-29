import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler } from 'express';

const businessId = 'a1234567-1234-4234-8234-123456789abc';
const otherId = 'b1234567-1234-4234-8234-123456789abc';
const dropId = 'd1234567-1234-4234-8234-123456789abc';
type Row = Record<string, unknown>;
type Call = {
  table: string; operation: string; filters: Row; greater: Row;
  projection?: string; payload?: Row; orders: { key: string; ascending: boolean }[];
};
const calls: Call[] = [];
let businesses: Row[];
let drops: Row[];
let failure: string | null;
let transportFailure: boolean;
let galleryError: boolean;
let authCalls: number;
const database = {
  from(table: string) {
    const call: Call = { table, operation: 'select', filters: {}, greater: {}, orders: [] };
    const query = {
      select(projection: string) { call.projection = projection; return query; },
      eq(key: string, value: unknown) { call.filters[key] = value; return query; },
      gt(key: string, value: unknown) { call.greater[key] = value; return query; },
      in(key: string, value: unknown[]) { call.filters[key] = value; return query; },
      order(key: string, options: { ascending: boolean }) { call.orders.push({ key, ...options }); return query; },
      limit() { return query; },
      update(payload: Row) { call.operation = 'update'; call.payload = payload; return query; },
      insert(payload: Row) { call.operation = 'insert'; call.payload = payload; return query; },
      async execute(single = false) {
        calls.push(call);
        if (table === 'profiles') return {
          data: { id: call.filters.id, role: call.filters.id === 'admin' ? 'ADMIN' : 'ENTERPRISE_OWNER' }, error: null,
        };
        if (transportFailure) throw new Error('isolated transport failure');
        if (failure === `${table}:${call.operation}`) return {
          data: null, error: { code: 'XX000', message: 'isolated database failure' },
        };
        if (call.operation === 'insert') {
          const row = { id: dropId, created_at: new Date().toISOString(), ...call.payload };
          drops.push(row);
          return { data: row, error: null };
        }
        let matches = (table === 'businesses' ? businesses : drops).filter((row) =>
          Object.entries(call.filters).every(([key, value]) => {
            if (key === 'business.status') return businesses.some((b) => b.id === row.business_id && b.status === value);
            return Array.isArray(value) ? value.includes(row[key]) : row[key] === value;
          }) && Object.entries(call.greater).every(([key, value]) => String(row[key]) > String(value)));
        for (const { key, ascending } of [...call.orders].reverse()) {
          matches = [...matches].sort((a, b) => String(a[key]).localeCompare(String(b[key])) * (ascending ? 1 : -1));
        }
        if (call.operation === 'update') matches.forEach((row) => Object.assign(row, call.payload));
        if (table === 'business_drops' && call.projection?.includes('business:')) {
          matches = matches.map((row) => {
            const business = businesses.find((b) => b.id === row.business_id)!;
            return { ...row, business: Object.fromEntries(
              ['id', 'name', 'slug', 'logo_image', 'modality', 'address', 'category'].map((key) => [key, business[key]]),
            ) };
          });
        }
        return { data: single ? matches[0] ?? null : matches, error: null };
      },
      single() { return query.execute(true); },
      maybeSingle() { return query.execute(true); },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        return query.execute().then(resolve, reject);
      },
    };
    return query;
  },
  async rpc(name: string) {
    if (name === 'public_business_gallery') return {
      data: [], error: galleryError ? { code: 'XX000', message: 'gallery failed' } : null,
    };
    return { data: null, error: null };
  },
};
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => database,
    getSupabaseAuthAdmin: () => ({ auth: { getUser: async (token: string) => {
      authCalls++;
      return { data: { user: token === 'invalid' ? null : { id: token } }, error: null };
    } } }),
  },
} as NodeModule;
const { businessRouter } = require('./business.routes') as typeof import('./business.routes');
const { dropsRouter, createDropSchema } = require('./business.drops') as typeof import('./business.drops');
const app = express();
app.use(express.json());
app.use('/api/v1/businesses', businessRouter);
app.use('/api/v1/drops', dropsRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
beforeEach(() => {
  calls.length = 0;
  failure = null;
  transportFailure = false;
  galleryError = false;
  authCalls = 0;
  businesses = [
    { id: businessId, owner_id: 'owner', status: 'APPROVED', name: 'Coffee', slug: 'coffee',
      logo_image: null, modality: 'PHYSICAL', address: 'Main street',
      category: { id: 'category', name: 'Food', slug: 'food' }, views_count: 2 },
    { id: otherId, owner_id: 'other', status: 'PENDING', name: 'Private', slug: 'private' },
  ];
  drops = [];
});

function activeDrop(overrides: Row = {}): Row {
  return { id: dropId, business_id: businessId, title: 'Fresh coffee', description: null,
    expires_at: '2099-01-01T00:00:00.000Z', created_at: '2026-01-01T00:00:00.000Z', ...overrides };
}
async function request(path: string, method = 'GET', body?: Row, token?: string) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
function dropCalls(operation?: string) {
  return calls.filter((call) => call.table === 'business_drops' && (!operation || call.operation === operation));
}
const mutationPath = `/businesses/${businessId}/drops`;

test('public discovery uses an inner approved business join and a bounded projection, newest first', async () => {
  drops = [
    activeDrop(),
    activeDrop({ id: 'newer', created_at: '2026-02-01T00:00:00.000Z' }),
    activeDrop({ id: 'hidden', business_id: otherId }),
    activeDrop({ id: 'expired', expires_at: '2000-01-01T00:00:00.000Z' }),
  ];
  const response = await request('/drops');
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(data.map((row: Row) => row.id), ['newer', dropId]);
  assert.deepEqual(Object.keys(data[0].business).sort(),
    ['id', 'name', 'slug', 'logo_image', 'modality', 'address', 'category'].sort());
  const call = dropCalls()[0];
  assert.equal(call.projection,
    'id,business_id,title,description,expires_at,created_at,business:businesses!inner(id,name,slug,logo_image,modality,address,category:categories(id,name,slug))');
  assert.equal(call.filters['business.status'], 'APPROVED');
  assert.ok(Date.parse(String(call.greater.expires_at)));
  assert.deepEqual(call.orders, [{ key: 'created_at', ascending: false }]);
  assert.equal(authCalls, 0);
});

test('expiration is strictly greater than now, including the exact boundary', async () => {
  const RealDate = Date;
  const now = '2026-11-29T12:00:00.000Z';
  class FixedDate extends RealDate {
    constructor(value?: string | number) { super(value ?? now); }
  }
  globalThis.Date = FixedDate as DateConstructor;
  try {
    drops = [activeDrop({ expires_at: now }), activeDrop({ id: 'future', expires_at: '2026-11-29T12:00:00.001Z' })];
    const response = await request('/drops');
    assert.deepEqual((await response.json()).data.map((row: Row) => row.id), ['future']);
    assert.equal(dropCalls()[0].greater.expires_at, now);
  } finally { globalThis.Date = RealDate; }
});

test('validation trims title/description, defaults duration, and permits nullable or omitted descriptions', () => {
  assert.deepEqual(createDropSchema.parse({ title: '  Good news  ', description: '  Today  ' }),
    { title: 'Good news', description: 'Today', durationHours: 24 });
  for (const description of [undefined, null, '', 'x'.repeat(240)]) {
    assert.equal(createDropSchema.safeParse({ title: 'x'.repeat(90), description, durationHours: 48 }).success, true);
  }
});

test('invalid bodies are rejected before ownership lookup or writes', async () => {
  const invalid = [
    {}, { title: null }, { title: 123 }, { title: ' abc ' }, { title: 'x'.repeat(91) },
    { title: 'Okay', description: 1 }, { title: 'Okay', description: 'x'.repeat(241) },
    ...[0, 12, 25, '24', null, true].map((durationHours) => ({ title: 'Okay', durationHours })),
  ];
  for (const body of invalid) {
    calls.length = 0;
    assert.equal((await request(mutationPath, 'POST', body, 'owner')).status, 400);
    assert.deepEqual(calls.map((call) => call.table), ['profiles']);
  }
});

test('authentication precedes UUID/body validation on both mutations', async () => {
  for (const method of ['POST', 'DELETE']) {
    const path = method === 'POST' ? '/businesses/bad/drops' : '/businesses/bad/drops/bad';
    assert.equal((await request(path, method, {})).status, 401);
    assert.equal((await request(path, method, {}, 'invalid')).status, 401);
    assert.equal((await request(path, method, {}, 'owner')).status, 400);
  }
  assert.equal(dropCalls().length, 0);
  assert.equal((await request(`${mutationPath}/bad`, 'DELETE', undefined, 'owner')).status, 400);
});

test('non-owner and non-owner administrator cannot create or delete', async () => {
  for (const token of ['other', 'admin']) {
    for (const method of ['POST', 'DELETE']) {
      const path = method === 'POST' ? mutationPath : `${mutationPath}/${dropId}`;
      assert.equal((await request(path, method, { title: 'Good news' }, token)).status, 404);
      assert.equal(dropCalls().length, 0);
    }
  }
});

test('owner creation expires only previous active rows before inserting with exact default duration', async () => {
  const expired = activeDrop({ id: 'old', expires_at: '2000-01-01T00:00:00.000Z' });
  const foreign = activeDrop({ id: 'foreign', business_id: otherId });
  drops = [activeDrop({ id: 'previous' }), expired, foreign];
  const response = await request(mutationPath, 'POST', { title: '  Good news  ' }, 'owner');
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.title, 'Good news');
  assert.equal(data.description, null);
  const [update, insert] = dropCalls();
  assert.deepEqual(dropCalls().map((call) => call.operation), ['update', 'insert']);
  assert.deepEqual(update.filters, { business_id: businessId });
  assert.equal(update.payload?.expires_at, update.greater.expires_at);
  assert.equal(Date.parse(data.expires_at) - Date.parse(String(update.payload?.expires_at)), 24 * 3600000);
  assert.equal(drops[0].expires_at, update.payload?.expires_at);
  assert.equal(expired.expires_at, '2000-01-01T00:00:00.000Z');
  assert.equal(foreign.expires_at, '2099-01-01T00:00:00.000Z');
  assert.equal(insert.payload?.business_id, businessId);
});

test('48-hour owner creation trims descriptions and also permits an owner with administrator role', async () => {
  businesses[0].owner_id = 'admin';
  const response = await request(mutationPath, 'POST',
    { title: 'Good news', description: '  Limited time  ', durationHours: 48 }, 'admin');
  assert.equal(response.status, 201);
  const { data } = await response.json();
  assert.equal(data.description, 'Limited time');
  assert.equal(Date.parse(data.expires_at) - Date.parse(String(dropCalls('update')[0].payload?.expires_at)), 48 * 3600000);
});

test('owner deletion expires a row scoped to business and drop, without touching another business', async () => {
  const foreign = activeDrop({ id: 'e1234567-1234-4234-8234-123456789abc', business_id: otherId });
  drops = [activeDrop(), foreign];
  const response = await request(`${mutationPath}/${dropId}`, 'DELETE', undefined, 'owner');
  assert.equal(response.status, 200);
  assert.deepEqual(dropCalls()[0].filters, { business_id: businessId, id: dropId });
  assert.ok(Date.parse(String(drops[0].expires_at)) <= Date.now());
  assert.equal(foreign.expires_at, '2099-01-01T00:00:00.000Z');
  assert.equal((await request(`${mutationPath}/${foreign.id}`, 'DELETE', undefined, 'owner')).status, 404);
  assert.equal(foreign.expires_at, '2099-01-01T00:00:00.000Z');
});

test('database errors propagate; failed expiration prevents insert and failed insert does not roll back expiration', async () => {
  for (const stage of ['businesses:select', 'business_drops:update', 'business_drops:insert']) {
    calls.length = 0;
    drops = [activeDrop()];
    failure = stage;
    const response = await request(mutationPath, 'POST', { title: 'Good news' }, 'owner');
    assert.equal(response.status, 500);
    assert.equal((await response.json()).error, 'isolated database failure');
    assert.equal(dropCalls('insert').length, stage === 'business_drops:insert' ? 1 : 0);
    if (stage === 'business_drops:insert') assert.ok(Date.parse(String(drops[0].expires_at)) <= Date.now());
  }
});

test('discovery and deletion database failures and transport failures remain errors', async () => {
  failure = 'business_drops:select';
  assert.equal((await request('/drops')).status, 500);
  failure = 'business_drops:update';
  assert.equal((await request(`${mutationPath}/${dropId}`, 'DELETE', undefined, 'owner')).status, 500);
  failure = null;
  transportFailure = true;
  assert.equal((await request('/drops')).status, 500);
});

test('list enrichment batches approved business IDs once and selects latest with an ID tie-break', async () => {
  businesses.push({ id: 'third', slug: 'third', status: 'APPROVED' });
  drops = [
    activeDrop({ id: 'older' }),
    activeDrop({ id: 'a', title: 'New announcement', created_at: '2026-02-01T00:00:00.000Z' }),
    activeDrop({ id: 'z', title: 'Tie winner', created_at: '2026-02-01T00:00:00.000Z' }),
    activeDrop({ id: 'expired', business_id: 'third', expires_at: '2000-01-01T00:00:00.000Z' }),
    activeDrop({ id: 'hidden', business_id: otherId }),
  ];
  const response = await request('/businesses');
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(data.map((row: Row) => row.id), [businessId, 'third']);
  assert.deepEqual(data[0].active_drop, {
    id: 'z', title: 'Tie winner', description: null, expires_at: '2099-01-01T00:00:00.000Z',
  });
  assert.equal(data[0].has_active_drop, true);
  assert.equal(data[1].active_drop, null);
  assert.equal(data[1].has_active_drop, false);
  assert.equal(dropCalls().length, 1);
  assert.deepEqual(dropCalls()[0].filters.business_id, [businessId, 'third']);
  assert.deepEqual(dropCalls()[0].orders, [
    { key: 'created_at', ascending: false }, { key: 'id', ascending: false },
  ]);
  assert.equal(calls.find((call) => call.table === 'businesses')?.filters.status, 'APPROVED');
});

test('empty list avoids the drops query; category filtering remains in effect', async () => {
  const response = await request('/businesses?categoryId=c1234567-1234-4234-8234-123456789abc');
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, []);
  assert.equal(dropCalls().length, 0);
  assert.equal(calls[0].filters.category_id, 'c1234567-1234-4234-8234-123456789abc');
});

test('list with no drops returns explicit null/false and preserves business fields', async () => {
  const response = await request('/businesses');
  const { data } = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data[0].name, 'Coffee');
  assert.equal(data[0].active_drop, null);
  assert.equal(data[0].has_active_drop, false);
  assert.equal(dropCalls().length, 1);
});

test('public profile uses the same active projection while preserving gallery and views', async () => {
  drops = [activeDrop({ description: 'Today only' })];
  const response = await request('/businesses/coffee');
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.deepEqual(data.active_drop, {
    id: dropId, title: 'Fresh coffee', description: 'Today only', expires_at: '2099-01-01T00:00:00.000Z',
  });
  assert.equal(data.has_active_drop, true);
  assert.deepEqual(data.gallery, []);
  assert.equal(data.views_count, 3);
  assert.deepEqual(dropCalls()[0].filters.business_id, [businessId]);
  assert.equal(dropCalls()[0].projection, 'id,business_id,title,description,expires_at,created_at');
});

test('profile excludes expired history and never enriches pending or missing businesses', async () => {
  drops = [activeDrop({ expires_at: '2000-01-01T00:00:00.000Z' })];
  const response = await request('/businesses/coffee');
  const { data } = await response.json();
  assert.equal(data.active_drop, null);
  assert.equal(data.has_active_drop, false);
  for (const slug of ['private', 'missing']) {
    calls.length = 0;
    assert.equal((await request(`/businesses/${slug}`)).status, 404);
    assert.equal(dropCalls().length, 0);
  }
});

test('enrichment failures do not silently report absence, and business/gallery errors prevent enrichment', async () => {
  failure = 'business_drops:select';
  for (const path of ['/businesses', '/businesses/coffee']) {
    assert.equal((await request(path)).status, 500);
  }
  calls.length = 0;
  failure = 'businesses:select';
  assert.equal((await request('/businesses')).status, 500);
  assert.equal(dropCalls().length, 0);
  failure = null;
  galleryError = true;
  assert.equal((await request('/businesses/coffee')).status, 500);
  assert.equal(dropCalls().length, 0);
});

test('private owner profile retains authentication and is not changed by public enrichment', async () => {
  assert.equal((await request('/businesses/me')).status, 401);
  const response = await request('/businesses/me', 'GET', undefined, 'other');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.id, otherId);
  assert.equal(dropCalls().length, 0);
});
