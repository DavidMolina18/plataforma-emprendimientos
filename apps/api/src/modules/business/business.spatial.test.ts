import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler } from 'express';
import { createBusinessSchema, updateBusinessSchema } from '@plataforma/shared';
import { mapBusinessesQuerySchema } from './business.validation';

const businessId = 'a1234567-1234-4234-8234-123456789abc';
const missingId = 'b1234567-1234-4234-8234-123456789abc';
const categoryId = 'c1234567-1234-4234-8234-123456789abc';
type Row = Record<string, unknown>;
type Call = {
  table: string; operation: string; filters: Row; payload?: Row; projection?: string;
  ordering?: { column: string; options: { ascending: boolean } }[];
};
const calls: Call[] = [];
let rows: Row[];
let databaseError: boolean;
let insertConflicts: number;
const rpcCalls: { name: string; args: Row }[] = [];
let mapResult: ({ lat: number; lng: number } & Row)[] | null;
let rpcError: { code: string; message: string } | null;
let throwRpc: boolean;
let activeDrops: Row[];

// Install the fake boundary before requiring routes; never instantiate real clients.
const database = {
  from(table: string) {
    const call: Call = { table, operation: 'select', filters: {} };
    calls.push(call);
    const query = {
      select(projection: string) { call.projection = projection; return query; },
      eq(key: string, value: unknown) { call.filters[key] = value; return query; },
      in(key: string, value: unknown[]) { call.filters[key] = value; return query; },
      gt(key: string, value: unknown) { call.filters[`${key}>`] = value; return query; },
      order(column: string, options: { ascending: boolean }) {
        (call.ordering ??= []).push({ column, options });
        return query;
      },
      limit() { return query; },
      insert(payload: Row) { call.operation = 'insert'; call.payload = payload; return query; },
      update(payload: Row) { call.operation = 'update'; call.payload = payload; return query; },
      async execute(single = false) {
        if (table === 'business_drops') return { data: activeDrops, error: null };
        if (table === 'profiles') return {
          data: { id: call.filters.id, role: call.filters.id === 'admin' ? 'ADMIN' : 'ENTERPRISE_OWNER' }, error: null,
        };
        if (databaseError) return { data: null, error: { code: 'XX000', message: 'isolated database failure' } };
        if (call.operation === 'insert') {
          if (insertConflicts-- > 0) return { data: null, error: { code: '23505', message: 'slug conflict' } };
          const row = { id: businessId, ...call.payload };
          rows.push(row);
          return { data: row, error: null };
        }
        const matches = rows.filter((row) => Object.entries(call.filters).every(([key, value]) => row[key] === value));
        if (call.operation === 'update') {
          // Undefined properties are omitted by JSON serialization in the real client.
          const payload = JSON.parse(JSON.stringify(call.payload)) as Row;
          matches.forEach((row) => Object.assign(row, payload));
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
  async rpc(name: string, args: Row) {
    rpcCalls.push({ name, args });
    if (throwRpc) throw new Error('isolated transport failure');
    return { data: name === 'get_businesses_in_bounds' ? mapResult : [], error: rpcError };
  },
};
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => database,
    getSupabaseAuthAdmin: () => ({ auth: { getUser: async (token: string) => ({
      data: { user: token === 'invalid' ? null : { id: token } }, error: null,
    }) } }),
  },
} as NodeModule;

const { businessRouter } = require('./business.routes') as typeof import('./business.routes');
const app = express();
app.use(express.json());
app.use('/businesses', businessRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
beforeEach(() => {
  calls.length = 0;
  databaseError = false;
  insertConflicts = 0;
  rpcCalls.length = 0;
  mapResult = [{ lat: 0, lng: -73 }];
  rpcError = null;
  throwRpc = false;
  activeDrops = [];
  rows = [{ id: businessId, owner_id: 'owner', slug: 'existing', status: 'APPROVED', views_count: 3,
    latitude: 12, longitude: 34, location: 'POINT(34 12)', delivery_zones: ['old'], modality: 'PHYSICAL' }];
});

async function request(path: string, method = 'GET', body?: Row, token?: string) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  calls.length = 0;
  rpcCalls.length = 0;
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/businesses${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const createBody = { name: 'New business', story: 'A business story', whatsapp: '+14155552671', categoryId };

test('main list retains coordinate/address fields and category join through active-drop enrichment', async () => {
  rows = [
    { id: businessId, status: 'APPROVED', category_id: categoryId, category: { id: categoryId, name: 'Food' },
      latitude: 0, longitude: 0, address: 'Zero coordinates', created_at: '2026-12-03T00:00:00Z' },
    { id: missingId, status: 'APPROVED', category_id: categoryId, category: { id: categoryId, name: 'Food' },
      latitude: null, longitude: null, address: null, created_at: '2026-12-01T00:00:00Z' },
    { id: 'pending', status: 'PENDING', category_id: categoryId, latitude: 1, longitude: 2, address: 'Hidden' },
  ];
  const activeDrop = { id: 'drop', title: 'Today', description: null, expires_at: '2099-01-01T00:00:00Z' };
  activeDrops = [{ ...activeDrop, business_id: businessId }];
  for (const suffix of ['', `?categoryId=${categoryId}`]) {
    const response = await request(suffix);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      success: true,
      data: [
        { ...rows[0], active_drop: activeDrop, has_active_drop: true },
        { ...rows[1], active_drop: null, has_active_drop: false },
      ],
    });
    assert.deepEqual(calls[0], {
      table: 'businesses', operation: 'select', projection: '*, category:categories(*)',
      filters: { status: 'APPROVED', ...(suffix ? { category_id: categoryId } : {}) },
      ordering: [{ column: 'created_at', options: { ascending: false } }],
    });
    assert.equal(calls[1].table, 'business_drops');
    assert.deepEqual(calls[1].filters.business_id, [businessId, missingId]);
    assert.deepEqual(rpcCalls, []);
  }
});

test('main list still applies category filtering without changing coordinate names', async () => {
  rows[0] = { ...rows[0], category_id: categoryId, address: 'Existing address' };
  rows.push({ ...rows[0], id: missingId, category_id: 'other', latitude: 0, longitude: 0 });
  const response = await request(`?categoryId=${categoryId}`);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].latitude, 12);
  assert.equal(result.data[0].longitude, 34);
  assert.equal(result.data[0].address, 'Existing address');
  assert.equal('lat' in result.data[0], false);
  assert.equal('lng' in result.data[0], false);
});

test('map preserves every deployed active-drop field without table enrichment', async () => {
  mapResult = [
    { lat: 0, lng: 0, has_active_drop: true, active_drop_title: 'Today only',
      active_drop_expires_at: '2026-11-30T12:00:00Z' },
    { lat: 1, lng: 1, has_active_drop: false, active_drop_title: null, active_drop_expires_at: null },
  ];
  const response = await request('/map?minLng=-10&minLat=-10&maxLng=10&maxLat=10');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: mapResult });
  assert.equal(calls.length, 0);
  assert.equal(rpcCalls.length, 1);
});

function mutation(operation = 'update') {
  const call = calls.find((entry) => entry.table === 'businesses' && entry.operation === operation);
  assert.ok(call);
  assert.ok(call.payload);
  return call as Call & { payload: Row };
}

test('shared create/update schemas retain requirements, coordinate limits and zone defaults', () => {
  assert.equal(createBusinessSchema.safeParse({}).success, false);
  for (const schema of [createBusinessSchema, updateBusinessSchema]) {
    const base = schema === createBusinessSchema ? createBody : {};
    for (const coordinates of [{ latitude: -90, longitude: -180 }, { latitude: 90, longitude: 180 },
      { latitude: 0, longitude: 0 }, {}, { latitude: null, longitude: null }, { latitude: 1 }]) {
      const parsed = schema.parse({ ...base, ...coordinates });
      assert.deepEqual(parsed.deliveryZones, []);
      for (const [key, value] of Object.entries(coordinates)) assert.equal(parsed[key as 'latitude' | 'longitude'], value);
    }
    for (const modality of ['PHYSICAL', 'HYBRID', 'ONLINE']) {
      assert.equal(schema.parse({ ...base, modality }).modality, modality);
    }
    assert.deepEqual(schema.parse({ ...base, deliveryZones: ['north', ''] }).deliveryZones, ['north', '']);
    for (const invalid of [
      { latitude: -90.1 }, { latitude: 90.1 }, { longitude: -180.1 }, { longitude: 180.1 },
      ...[NaN, Infinity, -Infinity, '0', '', false, [], {}].flatMap((value) => [{ latitude: value }, { longitude: value }]),
      { modality: 'online' }, { modality: null }, { modality: 'REMOTE' },
      ...[null, 'north', {}, [1], [null]].map((deliveryZones) => ({ deliveryZones })),
    ]) assert.equal(schema.safeParse({ ...base, ...invalid }).success, false, JSON.stringify(invalid));
  }
});

test('create persists mapped fields, session owner, pending status and lng/lat WKT without trusting protected fields', async () => {
  const response = await request('', 'POST', { ...createBody, latitude: 0, longitude: -73,
    deliveryZones: ['north'], modality: 'HYBRID', address: 'Address', logoUrl: 'https://example.com/logo.png',
    coverUrl: 'https://example.com/cover.png', owner_id: 'attacker', status: 'APPROVED', slug: 'injected',
    location: 'injected', delivery_zones: ['injected'], views_count: 999 }, 'owner');
  assert.equal(response.status, 201);
  const { payload } = mutation('insert');
  assert.deepEqual(payload, {
    name: createBody.name, tagline: '', story: createBody.story, whatsapp: createBody.whatsapp,
    category_id: categoryId, logo_image: 'https://example.com/logo.png', cover_image: 'https://example.com/cover.png',
    address: 'Address', latitude: 0, longitude: -73, location: 'POINT(-73 0)', delivery_zones: ['north'],
    owner_id: 'owner', slug: 'new-business', status: 'PENDING', modality: 'HYBRID',
  });
  assert.equal((await response.json()).success, true);
});

test('create preserves slug probing and insert retry behavior', async () => {
  rows.push({ slug: 'new-business' });
  insertConflicts = 1;
  assert.equal((await request('', 'POST', createBody, 'owner')).status, 201);
  const inserts = calls.filter((call) => call.operation === 'insert');
  assert.equal(inserts.length, 2);
  assert.equal(inserts[0].payload?.slug, 'new-business-2');
  assert.match(String(inserts[1].payload?.slug), /^new-business-\d+$/);
  assert.equal(inserts[1].payload?.location, null);
  assert.deepEqual(inserts[1].payload?.delivery_zones, []);
});

test('create and both update routes apply every location replacement case and preserve zero', async () => {
  const cases: { body: Row; location: string | null }[] = [
    { body: { latitude: 5, longitude: 0 }, location: 'POINT(0 5)' },
    { body: { latitude: 0, longitude: 0, modality: 'PHYSICAL' }, location: 'POINT(0 0)' },
    { body: { latitude: -90, longitude: 180, modality: 'HYBRID' }, location: 'POINT(180 -90)' },
    { body: { latitude: 5, longitude: 6, modality: 'ONLINE' }, location: null },
    { body: {}, location: null }, { body: { latitude: null, longitude: null }, location: null },
    { body: { latitude: 5 }, location: null }, { body: { longitude: 6 }, location: null },
    { body: { latitude: null, longitude: 6 }, location: null },
    { body: { latitude: 5, longitude: null }, location: null },
  ];
  for (const path of ['', `/${businessId}`, '/me']) {
    for (const { body, location } of cases) {
      const response = await request(path, path ? 'PATCH' : 'POST', { ...(path ? {} : createBody), ...body }, 'owner');
      assert.equal(response.status, path ? 200 : 201);
      const { payload } = mutation(path ? 'update' : 'insert');
      assert.equal(payload.location, location);
      assert.equal(payload.latitude, body.latitude);
      assert.equal(payload.longitude, body.longitude);
      assert.deepEqual(payload.delivery_zones, []);
      assert.equal(payload.modality, body.modality ?? (path ? undefined : 'PHYSICAL'));
    }
  }
});

test('omitted PATCH modality preserves stored ONLINE while retaining request-based geometry replacement', async () => {
  for (const path of [`/${businessId}`, '/me']) {
    rows[0].modality = 'ONLINE';
    rows[0].location = null;
    const response = await request(path, 'PATCH', { latitude: 0, longitude: 2 }, 'owner');
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.data.modality, 'ONLINE');
    assert.equal(result.data.location, 'POINT(2 0)');
    assert.equal(mutation().payload.modality, undefined);
  }
});

test('owner ID update constrains the actual UPDATE by both predicates and allowlists editable fields', async () => {
  const response = await request(`/${businessId}`, 'PATCH', { name: 'Changed', tagline: 'Tag', story: 'Changed story',
    whatsapp: '+14155552672', categoryId, address: null, logoUrl: null, coverUrl: 'https://example.com/cover.png',
    latitude: 0, longitude: 2, deliveryZones: ['east'], owner_id: 'attacker', status: 'REJECTED', slug: 'evil',
    views_count: 999, location: 'evil', delivery_zones: ['evil'] }, 'owner');
  assert.equal(response.status, 200);
  const call = mutation();
  assert.deepEqual(call.filters, { id: businessId, owner_id: 'owner' });
  const { updated_at, ...payload } = call.payload;
  assert.equal(typeof updated_at, 'string');
  assert.deepEqual(payload, { name: 'Changed', tagline: 'Tag', story: 'Changed story', whatsapp: '+14155552672',
    category_id: categoryId, address: null, logo_image: null, cover_image: 'https://example.com/cover.png',
    latitude: 0, longitude: 2, location: 'POINT(2 0)', delivery_zones: ['east'] });
  const result = await response.json();
  assert.equal(result.success, true);
  assert.equal(result.data.status, 'APPROVED');
  assert.equal(result.data.owner_id, 'owner');
});

test('unrelated PATCH clears location and zones; /me retains its owner-only predicate and envelope', async () => {
  for (const path of [`/${businessId}`, '/me']) {
    const response = await request(path, 'PATCH', { name: 'Unrelated' }, 'owner');
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.success, true);
    assert.equal(result.data.location, null);
    assert.deepEqual(result.data.delivery_zones, []);
    assert.equal(result.data.latitude, 12);
    assert.equal(result.data.longitude, 34);
    assert.deepEqual(mutation().filters, path === '/me' ? { owner_id: 'owner' } : { id: businessId, owner_id: 'owner' });
  }
  const response = await request('/me', 'GET', undefined, 'owner');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.id, businessId);
});

test('owner mutations reject missing/invalid auth, invalid IDs and invalid bodies before writes', async () => {
  for (const path of ['', `/${businessId}`, '/me']) {
    const method = path ? 'PATCH' : 'POST';
    for (const token of [undefined, 'invalid']) {
      assert.equal((await request(path, method, {}, token)).status, 401);
      assert.equal(calls.some((call) => call.table === 'businesses'), false);
    }
    for (const body of [{ latitude: '0' }, { longitude: 181 }, { deliveryZones: null }, { deliveryZones: [2] }, { modality: 'REMOTE' }, { modality: null }]) {
      const response = await request(path, method, { ...(path ? {} : createBody), ...body }, 'owner');
      assert.equal(response.status, 400);
      assert.equal((await response.json()).success, false);
      assert.equal(calls.some((call) => call.table === 'businesses'), false);
    }
  }
  assert.equal((await request('/bad-id', 'PATCH', {}, 'owner')).status, 400);
  assert.equal(calls.some((call) => call.table === 'businesses'), false);
});

test('unknown and not-owned IDs return identical 404s, including ADMIN without ownership', async () => {
  let expected: unknown;
  for (const [id, token] of [[missingId, 'owner'], [businessId, 'other'], [businessId, 'admin']]) {
    const response = await request(`/${id}`, 'PATCH', { name: 'Denied' }, token);
    assert.equal(response.status, 404);
    const body: unknown = await response.json();
    if (expected) assert.deepEqual(body, expected);
    expected = body;
    assert.deepEqual(mutation().filters, { id, owner_id: token });
    assert.equal(rows[0].name, undefined);
  }
  assert.equal((await request('/me', 'PATCH', {}, 'other')).status, 200);
});

test('create and both update routes propagate database failures as errors', async () => {
  databaseError = true;
  for (const path of ['', `/${businessId}`, '/me']) {
    const response = await request(path, path ? 'PATCH' : 'POST', path ? {} : createBody, 'owner');
    assert.equal(response.status, 500);
    assert.equal((await response.json()).success, false);
  }
});

test('/me replaces explicit zones and strips protected columns without changing owner resolution', async () => {
  const response = await request('/me', 'PATCH', { deliveryZones: ['west'], latitude: 0, longitude: 0,
    modality: 'ONLINE', location: 'injected', delivery_zones: ['injected'], owner_id: 'other',
    status: 'REJECTED', views_count: 999, slug: 'injected' }, 'owner');
  assert.equal(response.status, 200);
  const { payload, filters } = mutation();
  assert.deepEqual(filters, { owner_id: 'owner' });
  assert.deepEqual(payload.delivery_zones, ['west']);
  assert.equal(payload.location, null);
  assert.equal(payload.modality, 'ONLINE');
  for (const key of ['owner_id', 'status', 'views_count', 'slug']) assert.equal(key in payload, false);
  const result = await response.json();
  assert.equal(result.data.owner_id, 'owner');
  assert.equal(result.data.status, 'APPROVED');
  assert.equal(result.data.slug, 'existing');
});

const world = { minLng: '-180', minLat: '-90', maxLng: '180', maxLat: '90' };

test('exact modality survives create, both PATCH paths, owner reads and omitted PATCH for every mode', async () => {
  assert.equal(createBusinessSchema.parse(createBody).modality, 'PHYSICAL');
  assert.equal(updateBusinessSchema.parse({}).modality, undefined);
  const created = await request('', 'POST', createBody, 'new-owner');
  assert.equal((await created.json()).data.modality, 'PHYSICAL');
  for (const modality of ['PHYSICAL', 'HYBRID', 'ONLINE']) {
    const response = await request('', 'POST', { ...createBody, modality }, `new-${modality}`);
    assert.equal((await response.json()).data.modality, modality);
    assert.equal((await (await request('/me', 'GET', undefined, `new-${modality}`)).json()).data.modality, modality);
    for (const path of ['/me', `/${businessId}`]) {
      const updated = await request(path, 'PATCH', { modality, latitude: 0, longitude: 0, deliveryZones: [] }, 'owner');
      assert.equal((await updated.json()).data.modality, modality);
      assert.equal(mutation().payload.modality, modality);
      const omitted = await request(path, 'PATCH', { name: 'Unrelated' }, 'owner');
      assert.equal('modality' in mutation().payload, false);
      assert.equal((await omitted.json()).data.modality, modality);
      assert.equal((await (await request('/me', 'GET', undefined, 'owner')).json()).data.modality, modality);
    }
  }
});
const mapPath = (query: Record<string, string>) => `/map?${new URLSearchParams(query)}`;

test('map is public and uses exactly the typed six-argument RPC without detail or view effects', async () => {
  const response = await request(mapPath(world));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: mapResult });
  assert.deepEqual(rpcCalls, [{ name: 'get_businesses_in_bounds', args: {
    min_lng: -180, min_lat: -90, max_lng: 180, max_lat: 90, p_category_id: null, p_search: null,
  } }]);
  assert.deepEqual(calls, []);
  assert.equal(rows[0].views_count, 3);
});

test('map accepts equal endpoints, numeric decimal/exponent strings and optional category/search filters', async () => {
  for (const query of [
    { minLng: '0', minLat: '0', maxLng: '0', maxLat: '0' },
    { minLng: '-73.5', minLat: '-.5', maxLng: '1.8e2', maxLat: '+90' },
  ]) {
    const response = await request(mapPath({ ...query, categoryId, search: '  coffee shop  ' }));
    assert.equal(response.status, 200);
    assert.deepEqual(rpcCalls, [{ name: 'get_businesses_in_bounds', args: {
      min_lng: Number(query.minLng), min_lat: Number(query.minLat), max_lng: Number(query.maxLng),
      max_lat: Number(query.maxLat), p_category_id: categoryId, p_search: 'coffee shop',
    } }]);
    assert.deepEqual(calls, []);
  }
});

test('map normalizes empty filters to null and null/empty RPC results to empty arrays', async () => {
  for (const search of ['', '   ']) {
    for (const result of [[], null]) {
      mapResult = result;
      const response = await request(mapPath({ ...world, categoryId: '', search }));
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { success: true, data: [] });
      assert.deepEqual(rpcCalls[0].args, {
        min_lng: -180, min_lat: -90, max_lng: 180, max_lat: 90, p_category_id: null, p_search: null,
      });
    }
  }
});

test('map rejects every invalid bound form before RPC or any table/detail side effect', async () => {
  const invalidQueries: string[] = [];
  for (const key of Object.keys(world)) {
    const missing: Record<string, string> = { ...world };
    delete missing[key];
    invalidQueries.push(mapPath(missing));
    const limit = key.endsWith('Lng') ? 180 : 90;
    for (const value of ['', ' ', 'NaN', 'Infinity', '-Infinity', '1e309', 'bad', '1,2', '12abc', '0x10',
      String(limit + 0.01), String(-limit - 0.01)]) {
      invalidQueries.push(mapPath({ ...world, [key]: value }));
    }
    invalidQueries.push(`${mapPath(world)}&${key}=0`);
    invalidQueries.push(mapPath({ ...missing, [`${key}[]`]: '0' }));
    invalidQueries.push(mapPath({ ...missing, [`${key}[x]`]: '0' }));
  }
  invalidQueries.push(mapPath({ ...world, minLng: '1', maxLng: '-1' }));
  invalidQueries.push(mapPath({ ...world, minLat: '1', maxLat: '-1' }));
  for (const path of invalidQueries) {
    const response = await request(path);
    assert.equal(response.status, 400, path);
    assert.equal((await response.json()).success, false);
    assert.deepEqual(rpcCalls, [], path);
    assert.deepEqual(calls, [], path);
  }
});

test('map rejects invalid UUIDs and repeated/structured filters before RPC', async () => {
  for (const suffix of ['categoryId=bad', 'categoryId=%20', `categoryId=${categoryId}&categoryId=${categoryId}`,
    `categoryId[]=${categoryId}`, `categoryId[x]=${categoryId}`, 'search=a&search=b', 'search[]=a', 'search[x]=a']) {
    const response = await request(`${mapPath(world)}&${suffix}`);
    assert.equal(response.status, 400, suffix);
    assert.deepEqual(rpcCalls, [], suffix);
    assert.deepEqual(calls, [], suffix);
  }
  // Direct schema checks also cover structured values regardless of Express query parser settings.
  for (const key of [...Object.keys(world), 'categoryId', 'search']) {
    for (const value of [[], ['0'], {}, { x: '0' }, null, 0, true]) {
      assert.equal(mapBusinessesQuerySchema.safeParse({ ...world, [key]: value }).success, false);
    }
  }
});

test('map propagates RPC/unavailable-function/transport errors, never falling back to table scans', async () => {
  for (const code of ['XX000', 'PGRST202']) {
    rpcError = { code, message: 'isolated RPC failure' };
    const response = await request(mapPath(world));
    assert.equal(response.status, 500);
    assert.equal((await response.json()).success, false);
    assert.equal(rpcCalls.length, 1);
    assert.deepEqual(calls, []);
  }
  rpcError = null;
  throwRpc = true;
  assert.equal((await request(mapPath(world))).status, 500);
  assert.deepEqual(calls, []);
});

test('map route wins over slug while /me authentication and existing slug detail/view behavior remain intact', async () => {
  assert.equal((await request('/map')).status, 400);
  assert.equal(calls.length, 0);
  assert.deepEqual(rpcCalls, []);
  assert.equal((await request('/me')).status, 401);
  assert.equal(calls.length, 0);
  assert.equal((await request('/me', 'GET', undefined, 'owner')).status, 200);
  assert.deepEqual(calls.find((call) => call.table === 'businesses')?.filters, { owner_id: 'owner' });
  const response = await request('/existing');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.views_count, 4);
  assert.deepEqual(calls[0].filters, { slug: 'existing', status: 'APPROVED' });
  assert.deepEqual(rpcCalls, [
    { name: 'public_business_gallery', args: { target_business: businessId } },
    { name: 'increment_business_views', args: { target_slug: 'existing' } },
  ]);
});
