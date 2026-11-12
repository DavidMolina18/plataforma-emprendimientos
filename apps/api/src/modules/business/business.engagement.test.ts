import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler } from 'express';

const businessId = 'a1234567-1234-4234-8234-123456789abc';
const otherId = 'b1234567-1234-4234-8234-123456789abc';
const imageId = 'c1234567-1234-4234-8234-123456789abc';
const owner = 'owner';
type Row = Record<string, any>;
type Failure = { code: string; message: string };
let businesses: Row[];
let images: Row[];
let clickCount: number;
let failure: { table?: string; operation?: string; rpc?: string; error: Failure } | undefined;
let storageFailure: 'upload' | 'remove' | undefined;
let throwRpc = false;
const calls: Row[] = [];
const objects = new Set<string>();

function errorFor(table: string, operation: string) {
  return failure?.table === table && (!failure.operation || failure.operation === operation) ? failure.error : null;
}

const database = {
  from(table: string) {
    const call: Row = { table, filters: {}, operation: 'select', orders: [] };
    calls.push(call);
    let value: Row | undefined;
    const query = {
      select(projection: string, options?: Row) { call.projection = projection; call.options = options; return query; },
      eq(key: string, expected: unknown) { call.filters[key] = expected; return query; },
      is(key: string, expected: unknown) { call.filters[key] = expected; return query; },
      order(key: string, options: Row) { call.orders.push([key, options]); return query; },
      limit(count: number) { call.limit = count; return query; },
      update(payload: Row) { call.operation = 'update'; value = payload; return query; },
      delete() { call.operation = 'delete'; return query; },
      async execute(single = false) {
        const error = errorFor(table, call.operation);
        if (error) return { data: null, count: null, error };
        if (table === 'profiles') return { data: { id: call.filters.id, role: call.filters.id === 'admin' ? 'ADMIN' : 'ENTERPRISE_OWNER' }, error: null };
        if (table === 'whatsapp_clicks') return { data: null, count: clickCount, error: null };
        const source = table === 'businesses' ? businesses : images;
        let rows = source.filter((row) => Object.entries(call.filters).every(([key, expected]) => row[key] === expected));
        if (call.operation === 'update') rows.forEach((row) => Object.assign(row, value));
        if (call.operation === 'delete') images = images.filter((row) => !rows.includes(row));
        rows = [...rows].sort((a, b) => {
          for (const [key, options] of call.orders) {
            if (a[key] < b[key]) return options.ascending ? -1 : 1;
            if (a[key] > b[key]) return options.ascending ? 1 : -1;
          }
          return 0;
        });
        if (call.limit) rows = rows.slice(0, call.limit);
        if (call.projection && call.projection !== '*' && !call.projection.includes('*')) {
          rows = rows.map((row) => Object.fromEntries(call.projection.split(',').map((key: string) => [key, row[key]])));
        }
        return { data: single ? rows[0] ?? null : rows, error: null };
      },
      single() { return query.execute(true); },
      maybeSingle() { return query.execute(true); },
      then(resolve: (value: any) => any, reject: (error: unknown) => any) { return query.execute().then(resolve, reject); },
    };
    return query;
  },
  async rpc(name: string, args: Row) {
    calls.push({ rpc: name, args });
    if (throwRpc) throw new Error('isolated transport failure');
    if (failure?.rpc === name) return { data: null, error: failure.error };
    const business = businesses.find((row) => row.id === args.target_business);
    if (name === 'record_whatsapp_click') {
      const approved = business?.status === 'APPROVED';
      if (approved) clickCount += 1;
      return { data: approved, error: null };
    }
    if (name === 'public_business_gallery') {
      const data = business?.status === 'APPROVED' ? images.filter((row) => row.business_id === business.id && !row.deleted_at)
        .sort((a, b) => a.display_order - b.display_order || a.id.localeCompare(b.id))
        .map(({ id, image_url, caption, display_order }) => ({ id, image_url, caption, display_order })) : null;
      return { data, error: null };
    }
    if (name === 'add_business_gallery') {
      if (business?.owner_id !== args.target_owner) return { data: null, error: { code: '42501', message: 'ownership' } };
      const slot = [0, 1, 2, 3, 4].find((index) => !images.some((row) => row.business_id === args.target_business && row.display_order === index));
      if (slot === undefined) return { data: null, error: { code: 'P0001', message: 'full' } };
      const row = { id: args.image_id, business_id: args.target_business, image_url: args.target_url,
        storage_path: args.target_path, caption: args.target_caption, display_order: slot, deleted_at: null };
      images.push(row);
      return { data: row, error: null };
    }
    return { data: null, error: null }; // Existing view RPC.
  },
  storage: {
    from(bucket: string) {
      assert.equal(bucket, 'business-assets');
      return {
        getPublicUrl(path: string) { return { data: { publicUrl: `https://images.example/${path}` } }; },
        async upload(path: string, _buffer: Buffer, options: Row) {
          calls.push({ storage: 'upload', path, options });
          if (storageFailure === 'upload') return { error: { message: 'isolated upload failure' } };
          objects.add(path);
          return { error: null };
        },
        async remove(paths: string[]) {
          calls.push({ storage: 'remove', paths });
          if (storageFailure === 'remove') return { error: { message: 'isolated cleanup failure' } };
          paths.forEach((path) => objects.delete(path));
          return { data: [], error: null };
        },
      };
    },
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
const { createClickLimiter } = require('./business.analytics') as typeof import('./business.analytics');
const app = express();
app.use(express.json());
app.use('/businesses', businessRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

beforeEach(() => {
  businesses = [
    { id: businessId, owner_id: owner, status: 'APPROVED', slug: 'example', views_count: 9, created_at: '2026-11-01' },
    { id: otherId, owner_id: owner, status: 'PENDING', slug: 'older', views_count: 100, created_at: '2025-11-01' },
  ];
  images = [];
  clickCount = 0;
  failure = undefined;
  storageFailure = undefined;
  throwRpc = false;
  calls.length = 0;
  objects.clear();
});

async function request(path: string, method = 'GET', token?: string, body?: BodyInit) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  if (typeof body === 'string') headers['Content-Type'] = 'application/json';
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/businesses${path}`, { method, headers, body });
}

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]);
function form(options: { bytes?: Uint8Array; mime?: string; field?: string; caption?: string; extra?: boolean; duplicate?: boolean } = {}) {
  const data = new FormData();
  data.append(options.field ?? 'image', new Blob([new Uint8Array(options.bytes ?? png)], { type: options.mime ?? 'image/png' }), 'untrusted-name.png');
  if (options.caption !== undefined) data.append('caption', options.caption);
  if (options.extra) data.append('storage_path', '../../other');
  if (options.duplicate) data.append('image', new Blob([png], { type: 'image/png' }), 'second.png');
  return data;
}
function image(overrides: Row = {}) {
  const row = { id: imageId, business_id: businessId, image_url: 'https://images.example/product.png',
    caption: null, display_order: 0, deleted_at: null, storage_path: `gallery/${businessId}/${imageId}.png`, ...overrides };
  images.push(row);
  objects.add(row.storage_path);
  return row;
}

test('analytics and mutations authenticate before parsing IDs, ownership or multipart', async () => {
  for (const [path, method] of [['/me/analytics', 'GET'], ['/bad/gallery', 'POST'], ['/bad/gallery/bad', 'DELETE']]) {
    const response = await request(path, method);
    assert.equal(response.status, 401);
    if (path === '/me/analytics') assert.match(response.headers.get('cache-control')!, /no-store/);
  }
  assert.equal(calls.length, 0);
  assert.equal((await request('/me/analytics', 'GET', 'invalid')).status, 401);
});

test('gallery ownership precedes buffering and does not grant an admin override', async () => {
  for (const token of ['stranger', 'admin']) {
    assert.equal((await request(`/${businessId}/gallery`, 'POST', token, form({ bytes: new Uint8Array(6 * 1024 * 1024) }))).status, 404);
    assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', token)).status, 404);
  }
  assert.equal(calls.some((call) => call.storage), false);
});

test('gallery rejects invalid IDs, captions, fields, count, MIME, signature and size before storage', async () => {
  assert.equal((await request('/bad/gallery', 'POST', owner, form())).status, 400);
  assert.equal((await request(`/${businessId}/gallery/bad`, 'DELETE', owner)).status, 400);
  for (const payload of [
    form({ caption: 'x'.repeat(201) }), form({ extra: true }), form({ duplicate: true }),
    form({ field: 'logo' }), form({ mime: 'image/svg+xml' }), form({ mime: 'image/jpeg' }),
    form({ bytes: new Uint8Array(12) }), form({ bytes: new Uint8Array([137, 80, 78, 71, 0, 0, 0, 0, 0, 0, 0, 0]) }),
    new FormData(),
  ]) assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, payload)).status, 400);
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form({ bytes: new Uint8Array(5 * 1024 * 1024 + 1) }))).status, 413);
  assert.equal(calls.some((call) => call.storage), false);
});

test('raw click uses server-only RPC, accepts approved and rejects non-approved/unknown', async () => {
  assert.equal((await request(`/${businessId}/click-whatsapp`, 'POST')).status, 202);
  assert.equal(clickCount, 1);
  assert.deepEqual(calls[0], { rpc: 'record_whatsapp_click', args: { target_business: businessId } });
  for (const status of ['PENDING', 'REJECTED']) {
    businesses[0].status = status;
    assert.equal((await request(`/${businessId}/click-whatsapp`, 'POST')).status, 404);
  }
  assert.equal((await request(`/${imageId}/click-whatsapp`, 'POST')).status, 404);
  assert.equal(clickCount, 1);
  assert.equal((await request('/bad/click-whatsapp', 'POST')).status, 400);
  assert.equal((await request(`/${businessId}/click-whatsapp`, 'POST', undefined, '{"count":100,"created_at":"fake"}')).status, 400);
});

test('missing migration and ordinary click failures remain explicit errors', async () => {
  for (const code of ['PGRST202', 'XX000']) {
    failure = { rpc: 'record_whatsapp_click', error: { code, message: 'isolated failure' } };
    const response = await request(`/${businessId}/click-whatsapp`, 'POST');
    assert.equal(response.status, 500);
    const payload = await response.json();
    assert.equal(payload.success, false);
    if (code === 'PGRST202') assert.match(payload.error, /migration 0002/);
  }
});

test('public burst protection expires quotas and does not trust forwarded IPs', () => {
  let time = 0;
  const limiter = createClickLimiter(() => time);
  const response = { set() {} };
  function invoke(address: string) {
    let error: any;
    limiter({ socket: { remoteAddress: address }, headers: { 'x-forwarded-for': Math.random() } } as any,
      response as any, (value) => { error = value; });
    return error;
  }
  for (let n = 0; n < 30; n++) assert.equal(invoke('sender'), undefined);
  assert.equal(invoke('sender').statusCode, 429);
  time = 60_000;
  assert.equal(invoke('sender'), undefined);
  for (let n = 0; n < 599; n++) assert.equal(invoke(`sender-${n}`), undefined);
  assert.equal(invoke('new-sender').statusCode, 429);
});

test('analytics route resolves newest owned business, totals and ordered safe gallery, with no-store', async () => {
  image({ id: otherId, display_order: 4 });
  image({ display_order: 0 });
  image({ id: businessId, display_order: 2, deleted_at: '2026-11-01' });
  clickCount = 17;
  const response = await request('/me/analytics?owner_id=stranger', 'GET', owner);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control')!, /private, no-store/);
  assert.match(response.headers.get('vary')!, /Authorization/);
  const { data } = await response.json();
  assert.equal(data.views_count, 9);
  assert.equal(data.total_whatsapp_clicks, 17);
  assert.deepEqual(data.gallery.map((row: Row) => row.id), [imageId, otherId]);
  assert.equal(JSON.stringify(data).includes('storage_path'), false);
  const businessRead = calls.find((call) => call.table === 'businesses');
  assert.deepEqual(businessRead?.filters, { owner_id: owner });
  assert.deepEqual(businessRead?.orders, [['created_at', { ascending: false }]]);
  assert.equal(businessRead?.limit, 1);
  assert.deepEqual(calls.find((call) => call.table === 'whatsapp_clicks')?.options, { count: 'exact', head: true });
  assert.equal(calls.some((call) => call.rpc === 'increment_business_views'), false);
});

test('analytics reports empty/zero data honestly, isolates owners and fails on missing schema', async () => {
  businesses[0].views_count = null;
  assert.deepEqual((await (await request('/me/analytics', 'GET', owner)).json()).data,
    { views_count: 0, total_whatsapp_clicks: 0, gallery: [] });
  assert.equal((await (await request('/me/analytics', 'GET', 'stranger')).json()).data, null);
  for (const table of ['whatsapp_clicks', 'business_gallery']) {
    failure = { table, error: { code: '42P01', message: 'missing relation' } };
    const response = await request('/me/analytics', 'GET', owner);
    assert.equal(response.status, 500);
    assert.match((await response.json()).error, /migration 0002/);
  }
});

test('approved detail includes safe ordered gallery and preserves view increment', async () => {
  image({ display_order: 4 });
  image({ id: otherId, display_order: 0 });
  const response = await request('/example');
  assert.equal(response.status, 200);
  const { data } = await response.json();
  assert.equal(data.views_count, 10);
  assert.deepEqual(data.gallery.map((row: Row) => row.id), [otherId, imageId]);
  assert.equal(JSON.stringify(data.gallery).includes('storage_path'), false);
  assert.equal(data.total_whatsapp_clicks, undefined);
  assert.equal(calls.some((call) => call.rpc === 'increment_business_views'), true);
  for (const status of ['PENDING', 'REJECTED']) {
    businesses[0].status = status;
    calls.length = 0;
    assert.equal((await request('/example')).status, 404);
    assert.equal(calls.some((call) => call.rpc), false);
  }
  assert.equal((await request('/unknown')).status, 404);
});

test('public gallery missing migration or approval race fails, never fabricates an empty gallery', async () => {
  failure = { rpc: 'public_business_gallery', error: { code: 'PGRST202', message: 'missing function' } };
  assert.equal((await request('/example')).status, 500);
  failure = undefined;
  const original = database.rpc;
  database.rpc = async (name, args) => name === 'public_business_gallery' ? { data: null, error: null } : original(name, args);
  try { assert.equal((await request('/example')).status, 404); }
  finally { database.rpc = original; }
});

test('fifth image succeeds with canonical path and projection; sixth compensates rejected upload', async () => {
  for (let slot = 0; slot < 4; slot++) image({
    id: `existing-${slot}`, display_order: slot,
    storage_path: `gallery/${businessId}/00000000-0000-4000-8000-00000000000${slot}.png`,
  });
  const fifth = await request(`/${businessId}/gallery`, 'POST', owner, form({ caption: '  Product  ' }));
  assert.equal(fifth.status, 201);
  const row = (await fifth.json()).data;
  assert.equal(row.display_order, 4);
  assert.equal(row.caption, 'Product');
  assert.deepEqual(Object.keys(row).sort(), ['caption', 'display_order', 'id', 'image_url']);
  const uploaded = calls.find((call) => call.storage === 'upload')!;
  assert.match(uploaded.path, new RegExp(`^gallery/${businessId}/[0-9a-f-]+\\.png$`));
  assert.deepEqual(uploaded.options, { contentType: 'image/png', upsert: false });
  const sixth = await request(`/${businessId}/gallery`, 'POST', owner, form());
  assert.equal(sixth.status, 409);
  assert.equal(images.length, 5);
  assert.equal(objects.size, 5);
  assert.equal(calls.filter((call) => call.storage === 'remove').length, 1);
});

test('upload failures skip DB insertion; definite rejection compensates, cleanup failure is explicit', async () => {
  storageFailure = 'upload';
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form())).status, 500);
  assert.equal(calls.some((call) => call.rpc === 'add_business_gallery'), false);
  storageFailure = undefined;
  failure = { rpc: 'add_business_gallery', error: { code: 'PGRST202', message: 'missing RPC' } };
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form())).status, 500);
  assert.equal(objects.size, 0);
  storageFailure = 'remove';
  const response = await request(`/${businessId}/gallery`, 'POST', owner, form());
  assert.equal(response.status, 500);
  assert.match((await response.json()).error, /cleanup failed/);
  assert.equal(objects.size, 1);
});

test('ambiguous insert outcomes retain object rather than deleting a potentially committed image', async () => {
  failure = { rpc: 'add_business_gallery', error: { code: '', message: 'transport failure' } };
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form())).status, 500);
  throwRpc = true;
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form())).status, 500);
  assert.equal(objects.size, 2);
  assert.equal(calls.some((call) => call.storage === 'remove'), false);
});

test('concurrent HTTP uploads handle the DB overflow response without leaking the rejected object', async () => {
  // This exercises concurrent API handling against a mocked invariant, NOT
  // real PostgreSQL lock scheduling, isolation, constraints or grants.
  for (let slot = 0; slot < 4; slot++) image({
    id: `existing-${slot}`, display_order: slot,
    storage_path: `gallery/${businessId}/00000000-0000-4000-8000-00000000000${slot}.png`,
  });
  const responses = await Promise.all([
    request(`/${businessId}/gallery`, 'POST', owner, form()),
    request(`/${businessId}/gallery`, 'POST', owner, form()),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  assert.equal(images.length, 5);
  assert.equal(objects.size, 5);
});

test('ownership changes rejected by insert RPC compensate upload; owner-query errors fail before storage', async () => {
  failure = { rpc: 'add_business_gallery', error: { code: '42501', message: 'owner changed' } };
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form())).status, 404);
  assert.equal(objects.size, 0);
  calls.length = 0;
  failure = { table: 'businesses', error: { code: 'XX000', message: 'owner read failed' } };
  assert.equal((await request(`/${businessId}/gallery`, 'POST', owner, form())).status, 500);
  assert.equal(calls.some((call) => call.storage), false);
});

test('JPEG and WebP uploads use sniffed MIME and extension, never the original filename', async () => {
  const jpeg = new Uint8Array([255, 216, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webp = new Uint8Array(Buffer.from('RIFFxxxxWEBP'));
  for (const [bytes, mime, extension] of [[jpeg, 'image/jpeg', '.jpg'], [webp, 'image/webp', '.webp']] as const) {
    const response = await request(`/${businessId}/gallery`, 'POST', owner, form({ bytes, mime }));
    assert.equal(response.status, 201);
    const uploaded = calls.filter((call) => call.storage === 'upload').at(-1)!;
    assert.ok(uploaded.path.endsWith(extension));
    assert.equal(uploaded.options.contentType, mime);
  }
});

test('delete scopes image to business and refuses arbitrary stored paths', async () => {
  image({ business_id: otherId });
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 404);
  images[0].business_id = businessId;
  images[0].storage_path = 'logos/victim.png';
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 500);
  assert.equal(calls.some((call) => call.storage === 'remove'), false);
});

test('failed tombstone write never removes object or hides row', async () => {
  const row = image();
  failure = { table: 'business_gallery', operation: 'update', error: { code: 'XX000', message: 'write failed' } };
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 500);
  assert.equal(row.deleted_at, null);
  assert.equal(objects.size, 1);
  assert.equal(calls.some((call) => call.storage === 'remove'), false);
});

test('storage delete failure leaves hidden retryable row, then retry succeeds', async () => {
  const row = image();
  storageFailure = 'remove';
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 500);
  assert.ok(row.deleted_at);
  assert.equal(objects.size, 1);
  const analytics = (await (await request('/me/analytics', 'GET', owner)).json()).data;
  assert.deepEqual(analytics.gallery, []);
  storageFailure = undefined;
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 200);
  assert.equal(images.length, 0);
  assert.equal(objects.size, 0);
});

test('final row delete failure retains tombstone; missing object on retry is safe', async () => {
  const row = image();
  failure = { table: 'business_gallery', operation: 'delete', error: { code: 'XX000', message: 'delete failed' } };
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 500);
  assert.ok(row.deleted_at);
  assert.equal(objects.size, 0);
  assert.equal(images.length, 1);
  failure = undefined;
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 200);
  assert.equal(images.length, 0);
  assert.equal((await request(`/${businessId}/gallery/${imageId}`, 'DELETE', owner)).status, 404);
});
