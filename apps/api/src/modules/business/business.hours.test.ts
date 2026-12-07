import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler } from 'express';

// Install both boundaries before any runtime imports: never load dotenv or real clients.
const environment = require.resolve('../../config/env');
require.cache[environment] = {
  id: environment, filename: environment, loaded: true,
  exports: { env: { NODE_ENV: 'test' }, isDevelopment: false },
} as NodeModule;
const boundary = require.resolve('../../config/supabase');
type Row = Record<string, unknown>;
type Call = { table: string; operation: string; filters: Row; payload?: Row; projection?: string };
const calls: Call[] = [];
const rpcCalls: { name: string; args: Row }[] = [];
const businessId = 'a1234567-1234-4234-8234-123456789abc';
const missingId = 'b1234567-1234-4234-8234-123456789abc';
let rows: Row[] = [];
let failure: 'returned' | 'thrown' | undefined;
let spatialResult: unknown;

const database = {
  from(table: string) {
    const call: Call = { table, operation: 'select', filters: {} };
    calls.push(call);
    const query = {
      select(projection: string) { call.projection = projection; return query; },
      eq(key: string, value: unknown) { call.filters[key] = value; return query; },
      in() { return query; },
      gt() { return query; },
      order() { return query; },
      limit() { return query; },
      update(payload: Row) { call.operation = 'update'; call.payload = payload; return query; },
      async execute(single = false) {
        if (table === 'profiles') return {
          data: { id: call.filters.id, role: call.filters.id === 'admin' ? 'ADMIN' : 'ENTERPRISE_OWNER' }, error: null,
        };
        if (failure === 'thrown') throw new Error('isolated database transport failure');
        if (failure === 'returned') return { data: null, error: { message: 'isolated database failure' } };
        if (table === 'business_drops') return { data: [], error: null };
        const matches = rows.filter((row) => Object.entries(call.filters).every(([key, value]) => row[key] === value));
        if (call.operation === 'update') {
          const payload = JSON.parse(JSON.stringify(call.payload)) as Row;
          matches.forEach((row) => Object.assign(row, payload));
        }
        const projection = call.projection;
        const data = projection && !projection.includes('*')
          ? matches.map((row) => Object.fromEntries(projection.split(/,(?![^()]*\))/).map((key) => [
            key.startsWith('category:') ? 'category' : key,
            key.startsWith('category:') ? row.category : row[key],
          ]))) : matches;
        return { data: single ? data[0] ?? null : data, error: null };
      },
      single() { return query.execute(true); },
      maybeSingle() { return query.execute(true); },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        return query.execute().then(resolve, reject);
      },
    };
    return query;
  },
  async rpc(name: string, args: Row) {
    rpcCalls.push({ name, args });
    if (name === 'public_business_gallery') return { data: [], error: null };
    return { data: name === 'increment_business_views' ? null : spatialResult, error: null };
  },
};
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => database,
    getSupabaseAuthAdmin: () => ({ auth: { getUser: async (token: string) => ({
      data: { user: token === 'invalid' ? null : { id: token } }, error: null,
    }) } }),
  },
} as NodeModule;

const { openingHoursSchema, updateOpeningHoursSchema } =
  require('./business.hours') as typeof import('./business.hours');
const { updateBusinessWithHoursSchema } =
  require('./business.validation') as typeof import('./business.validation');

const slot = { open: '09:00', close: '17:30' };
const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

const { businessRouter } = require('./business.routes') as typeof import('./business.routes');
const app = express();
app.use(express.json());
app.use('/api/v1/businesses', businessRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

beforeEach(() => {
  calls.length = 0;
  rpcCalls.length = 0;
  failure = undefined;
  spatialResult = [];
  rows = [{
    id: businessId, owner_id: 'owner', name: 'Original name', slug: 'original', status: 'APPROVED',
    opening_hours: { mon: [slot] }, latitude: 12, longitude: 34, location: 'POINT(34 12)',
    delivery_zones: ['original'], modality: 'PHYSICAL', updated_at: '2026-01-01T00:00:00.000Z',
    views_count: 2, category: { id: 'category', name: 'Food', slug: 'food' },
  }];
});

async function request(path: string, method = 'GET', body?: unknown, token?: string) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/businesses${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function mutations() {
  return calls.filter((call) => call.table === 'businesses' && call.operation === 'update');
}

test('nullable hours preserve empty object, every optional day and zero to two slots', () => {
  for (const value of [null, {}, ...days.flatMap((day) => [
    { [day]: [] }, { [day]: [slot] }, { [day]: [slot, { open: '18:00', close: '22:00' }] },
  ]), Object.fromEntries(days.map((day) => [day, [slot]]))]) {
    assert.deepEqual(openingHoursSchema.parse(value), value);
  }
});

test('exact HH:mm accepts inclusive boundaries without trimming or coercion', () => {
  assert.equal(openingHoursSchema.safeParse({ mon: [{ open: '00:00', close: '23:59' }] }).success, true);
  for (const time of ['9:00', '09:0', '24:00', '23:60', '12:99', '-1:00', '09:00:00',
    ' 09:00', '09:00 ', '09:00\n', '', '９:00', 900, null, false]) {
    for (const key of ['open', 'close']) {
      assert.equal(openingHoursSchema.safeParse({ mon: [{ ...slot, [key]: time }] }).success, false, `${key}: ${String(time)}`);
    }
  }
});

test('equal times fail but overnight, overlapping and unsorted slots remain valid', () => {
  assert.equal(openingHoursSchema.safeParse({ mon: [{ open: '09:00', close: '09:00' }] }).success, false);
  for (const value of [
    { mon: [{ open: '22:00', close: '02:00' }] },
    { mon: [slot, { open: '10:00', close: '18:00' }] },
    { mon: [{ open: '18:00', close: '22:00' }, slot] },
  ]) assert.deepEqual(openingHoursSchema.parse(value), value);
});

test('invalid root, day, slot shapes and more than two slots fail', () => {
  for (const value of [undefined, [], '', 'null', JSON.stringify({ mon: [slot] }), 1, true,
    { mon: null }, { mon: slot }, { mon: '[]' }, { mon: [null] }, { mon: [[]] },
    { mon: [{}] }, { mon: [{ open: '09:00' }] }, { mon: [{ close: '17:00' }] },
    { mon: [slot, slot, slot] }]) {
    assert.equal(openingHoursSchema.safeParse(value).success, false, JSON.stringify(value));
  }
});

test('ordinary object stripping excludes unrecognized days and protected payload fields', () => {
  assert.deepEqual(openingHoursSchema.parse({ monday: [slot], mon: [{ ...slot, injected: true }] }), { mon: [slot] });
  assert.deepEqual(updateOpeningHoursSchema.parse({ opening_hours: null, owner_id: 'other' }), { opening_hours: null });
});

test('PUT requires hours while local PATCH preserves absent/null/empty distinctions and existing defaults', () => {
  assert.equal(updateOpeningHoursSchema.safeParse({}).success, false);
  assert.equal(updateOpeningHoursSchema.safeParse({ opening_hours: undefined }).success, false);
  for (const opening_hours of [null, {}, { mon: [slot] }]) {
    assert.deepEqual(updateOpeningHoursSchema.parse({ opening_hours }), { opening_hours });
    assert.deepEqual(updateBusinessWithHoursSchema.parse({ opening_hours }), { opening_hours, deliveryZones: [] });
  }
  const parsed = updateBusinessWithHoursSchema.parse({ name: 'New name', status: 'APPROVED' });
  assert.deepEqual(parsed, { name: 'New name', deliveryZones: [] });
  assert.equal(Object.hasOwn(parsed, 'opening_hours'), false);
  assert.equal(Object.hasOwn(parsed, 'modality'), false);
  assert.equal(updateBusinessWithHoursSchema.safeParse({ opening_hours: '{}' }).success, false);
});

test('owner PUT persists object, null and empty schedules with a narrow success projection', async () => {
  for (const opening_hours of [{ fri: [{ open: '22:00', close: '02:00' }] }, null, {}]) {
    calls.length = 0;
    const before = { ...rows[0] };
    const response = await request(`/${businessId}/hours`, 'PUT', {
      opening_hours, owner_id: 'attacker', status: 'REJECTED', slug: 'changed',
      latitude: 1, longitude: 2, location: 'POINT(2 1)', deliveryZones: ['changed'], name: 'Changed',
    }, 'owner');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: { opening_hours } });
    const [write] = mutations();
    assert.equal(mutations().length, 1);
    assert.deepEqual(write.filters, { id: businessId, owner_id: 'owner' });
    assert.equal(write.projection, 'opening_hours');
    assert.deepEqual(Object.keys(write.payload ?? {}).sort(), ['opening_hours', 'updated_at']);
    assert.deepEqual(write.payload?.opening_hours, opening_hours);
    assert.ok(Number.isFinite(Date.parse(String(write.payload?.updated_at))));
    assert.deepEqual(rows[0], { ...before, opening_hours, updated_at: write.payload?.updated_at });
    assert.equal(rpcCalls.length, 0);
  }
});

test('ADMIN must be exact owner; unknown and non-owned PUTs share 404 without modifying rows', async () => {
  const original = structuredClone(rows);
  for (const [id, token] of [[businessId, 'other'], [businessId, 'admin'], [missingId, 'owner']]) {
    calls.length = 0;
    const response = await request(`/${id}/hours`, 'PUT', { opening_hours: null }, token);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { success: false, error: 'Business not found' });
    assert.deepEqual(mutations()[0].filters, { id, owner_id: token });
    assert.deepEqual(rows, original);
  }
  rows[0].owner_id = 'admin';
  const response = await request(`/${businessId}/hours`, 'PUT', { opening_hours: null }, 'admin');
  assert.equal(response.status, 200);
  assert.equal(rows[0].opening_hours, null);
});

test('PUT authenticates before ID/body validation and rejects invalid requests before business writes', async () => {
  for (const token of [undefined, 'invalid']) {
    calls.length = 0;
    assert.equal((await request('/bad/hours', 'PUT', {}, token)).status, 401);
    assert.equal(calls.length, 0);
  }
  for (const [id, body] of [
    ['bad', { opening_hours: null }], [businessId, undefined], [businessId, {}],
    [businessId, null], [businessId, { opening_hours: '{}' }],
    [businessId, { opening_hours: { sun: [slot, slot, slot] } }],
    [businessId, { opening_hours: { tue: [{ open: '24:00', close: '01:00' }] } }],
    [businessId, { opening_hours: { wed: [{ open: '10:00', close: '10:00' }] } }],
  ] as const) {
    calls.length = 0;
    assert.equal((await request(`/${id}/hours`, 'PUT', body, 'owner')).status, 400);
    assert.equal(calls.some((call) => call.table === 'businesses'), false);
  }
});

test('PUT propagates returned and rejected database failures instead of reporting success', async () => {
  for (const mode of ['returned', 'thrown'] as const) {
    failure = mode;
    const original = structuredClone(rows);
    const response = await request(`/${businessId}/hours`, 'PUT', { opening_hours: null }, 'owner');
    assert.equal(response.status, 500);
    assert.equal((await response.json()).success, false);
    assert.deepEqual(rows, original);
  }
});

test('both PATCH paths persist supplied schedules and do not overwrite omitted hours', async () => {
  for (const path of ['/me', `/${businessId}`]) {
    for (const opening_hours of [{ sun: [] }, null, {}]) {
      calls.length = 0;
      const response = await request(path, 'PATCH', { opening_hours }, 'owner');
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).data.opening_hours, opening_hours);
      assert.deepEqual(rows[0].opening_hours, opening_hours);
      assert.deepEqual(mutations()[0].payload?.opening_hours, opening_hours);
      assert.equal(mutations()[0].filters.owner_id, 'owner');
      if (path !== '/me') assert.equal(mutations()[0].filters.id, businessId);
    }
    rows[0].opening_hours = { mon: [slot] };
    calls.length = 0;
    assert.equal((await request(path, 'PATCH', { name: 'Edited' }, 'owner')).status, 200);
    assert.equal(Object.hasOwn(mutations()[0].payload ?? {}, 'opening_hours'), false);
    assert.deepEqual(rows[0].opening_hours, { mon: [slot] });
    // Preserve the preexisting general PATCH replacement contract, unlike the narrow PUT.
    assert.equal(rows[0].location, null);
    assert.deepEqual(rows[0].delivery_zones, []);
  }
});

test('both PATCH paths validate hours before writes and never parse stringified multipart fields', async () => {
  for (const path of ['/me', `/${businessId}`]) {
    for (const opening_hours of ['{}', 'null', { mon: null }, { mon: [{ open: '9:00', close: '17:00' }] }]) {
      calls.length = 0;
      assert.equal((await request(path, 'PATCH', { opening_hours }, 'owner')).status, 400);
      assert.equal(mutations().length, 0);
    }
  }
});

test('catalog, approved detail and owner reads retain populated, null and empty hours', async () => {
  for (const opening_hours of [{ mon: [slot], sun: [] }, null, {}]) {
    rows[0].opening_hours = opening_hours;
    for (const path of ['', '/original', '/me']) {
      calls.length = 0;
      rpcCalls.length = 0;
      const response = await request(path, 'GET', undefined, path === '/me' ? 'owner' : undefined);
      assert.equal(response.status, 200);
      const body = await response.json();
      const data = path === '' ? body.data[0] : body.data;
      assert.deepEqual(data.opening_hours, opening_hours);
      assert.deepEqual(data.category, rows[0].category);
      const read = calls.find((call) => call.table === 'businesses');
      if (path === '/original') {
        assert.ok(read?.projection?.split(',').includes('opening_hours'));
        assert.equal(Object.hasOwn(data, 'owner_id'), false);
        assert.deepEqual(data.gallery, []);
        assert.equal(data.views_count, 3);
        assert.deepEqual(rpcCalls.map((call) => call.name), ['public_business_gallery', 'increment_business_views']);
      } else {
        assert.equal(read?.projection, '*, category:categories(*)');
      }
      if (path !== '/me') assert.equal(read?.filters.status, 'APPROVED');
      else assert.equal(read?.filters.owner_id, 'owner');
      if (path === '' || path === '/original') {
        assert.equal(data.active_drop, null);
        assert.equal(data.has_active_drop, false);
      }
    }
  }
});

test('hours exposure does not bypass approval or owner-read selection', async () => {
  for (const status of ['PENDING', 'REJECTED']) {
    rows[0].status = status;
    assert.deepEqual((await (await request('')).json()).data, []);
    assert.equal((await request('/original')).status, 404);
  }
  assert.equal((await request('/me')).status, 401);
  assert.equal((await (await request('/me', 'GET', undefined, 'other')).json()).data, null);
  assert.deepEqual((await (await request('/me', 'GET', undefined, 'owner')).json()).data.opening_hours, { mon: [slot] });
});

test('existing admin listing and status-update envelopes retain hours without editing them', async () => {
  for (const opening_hours of [null, {}, { mon: [slot] }]) {
    rows[0].opening_hours = opening_hours;
    const listing = await request('?status=APPROVED', 'GET', undefined, 'admin');
    assert.equal(listing.status, 200);
    assert.deepEqual((await listing.json()).data[0].opening_hours, opening_hours);
    assert.match(listing.headers.get('cache-control') ?? '', /private, no-store/);
    calls.length = 0;
    const updated = await request(`/${businessId}/status`, 'PATCH', {
      status: 'APPROVED', opening_hours: { sun: [] },
    }, 'admin');
    assert.equal(updated.status, 200);
    assert.deepEqual((await updated.json()).data.opening_hours, opening_hours);
    assert.deepEqual(mutations()[0].payload, { status: 'APPROVED' });
  }
});

test('both spatial endpoints retain every hours/open-state combination without coercion or table effects', async () => {
  const values = [null, {}, { mon: [{ open: '22:00', close: '02:00' }] }];
  spatialResult = values.flatMap((opening_hours) => [true, false, null].map((is_open_now) => ({
    id: 'duplicate', opening_hours, is_open_now, lat: 0, lng: 0,
    distance_meters: 70, opaque_fixture: { unchanged: true },
  })));
  for (const path of ['/map?minLng=-180&minLat=-90&maxLng=180&maxLat=90', '/nearby?lat=0&lng=0']) {
    calls.length = 0;
    rpcCalls.length = 0;
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: spatialResult });
    assert.equal(calls.length, 0);
    assert.equal(rpcCalls.length, 1);
    assert.equal(rpcCalls[0].name, path.startsWith('/map') ? 'get_businesses_in_bounds' : 'get_nearby_businesses');
  }
});

test('hours retention preserves legacy spatial null, empty and opaque-field passthrough semantics', async () => {
  for (const value of [null, [], [{ opaque_fixture: true }]]) {
    spatialResult = value;
    assert.deepEqual(await (await request('/nearby?lat=0&lng=0')).json(), { success: true, data: value });
    assert.deepEqual(await (await request('/map?minLng=0&minLat=0&maxLng=1&maxLat=1')).json(), {
      success: true, data: value ?? [],
    });
  }
});
