import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler } from 'express';

const businessId = 'a1234567-1234-4234-8234-123456789abc';
const sample = [
  { day: '2026-12-05', profile_views: 14, qr_scans: 3, whatsapp_clicks: 5, directions_clicks: 2 },
  { day: '2026-12-06', profile_views: 8, qr_scans: 1, whatsapp_clicks: 4, directions_clicks: 1 },
];
const calls: { table?: string; projection?: string; filters?: Record<string, unknown>; rpc?: string; args?: unknown }[] = [];
let rows: unknown;
let owner = 'owner';
let exists = true;
let lookupError = false;
let lookupThrow = false;
let rpcError = false;
let rpcThrow = false;
const database = {
  from(table: string) {
    const call = { table, projection: '', filters: {} as Record<string, unknown> };
    calls.push(call);
    const query = {
      select(projection: string) { call.projection = projection; return query; },
      eq(key: string, value: unknown) { call.filters[key] = value; return query; },
      single() {
        assert.equal(table, 'profiles');
        return Promise.resolve({ data: { id: call.filters.id, role: call.filters.id === 'admin' ? 'ADMIN' : 'ENTERPRISE_OWNER' }, error: null });
      },
      maybeSingle() {
        assert.equal(table, 'businesses');
        if (lookupThrow) return Promise.reject(new Error('business transport failed'));
        return Promise.resolve({
          data: exists ? { id: businessId, owner_id: owner, status: 'PENDING' } : null,
          error: lookupError ? { message: 'business read failed' } : null,
        });
      },
    };
    return query;
  },
  async rpc(name: string, args: unknown) {
    calls.push({ rpc: name, args });
    assert.equal(name, 'get_business_telemetry');
    if (rpcThrow) throw new Error('RPC transport failed');
    return { data: rows, error: rpcError ? { message: 'RPC unavailable' } : null };
  },
};
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => database,
    getSupabaseAuthAdmin: () => ({
      auth: { async getUser(token: string) {
        return token === 'invalid' ? { data: { user: null }, error: { message: 'expired' } }
          : { data: { user: { id: token } }, error: null };
      } },
    }),
  },
} as NodeModule;
const { businessRouter } = require('./business.routes') as typeof import('./business.routes');
const app = express();
app.use('/api/v1/businesses', businessRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
beforeEach(() => {
  rows = structuredClone(sample);
  calls.length = 0;
  owner = 'owner';
  exists = true;
  lookupError = lookupThrow = rpcError = rpcThrow = false;
});
async function request(token?: string, query = '', id = businessId) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/businesses/${id}/analytics${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}
function assertPrivate(response: globalThis.Response) {
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.match(response.headers.get('vary')!, /Authorization/);
}

test('private cache headers and authentication precede ID/query parsing and DB analytics', async () => {
  for (const token of [undefined, 'invalid']) {
    const response = await request(token, '?days=bad', 'bad');
    assert.equal(response.status, 401);
    assertPrivate(response);
    assert.equal((await response.json()).success, false);
  }
  assert.equal(calls.length, 0);
});

test('owner receives exact sample summary/numeric series/default30 and scoped RPC args', async () => {
  const response = await request('owner');
  assert.equal(response.status, 200);
  assertPrivate(response);
  assert.deepEqual(await response.json(), { success: true, data: {
    days: 30,
    summary: { totalViews: 26, totalQrScans: 4, totalWhatsappClicks: 9, totalDirectionsClicks: 3, conversionRate: 46.2 },
    series: sample,
  } });
  assert.deepEqual(calls, [
    { table: 'profiles', projection: '*', filters: { id: 'owner' } },
    { table: 'businesses', projection: 'id,owner_id', filters: { id: businessId } },
    { rpc: 'get_business_telemetry', args: { p_business_id: businessId, p_days: 30 } },
  ]);
});

test('ADMIN can read another owner; stranger cannot invoke RPC or select business status', async () => {
  assert.equal((await request('admin')).status, 200);
  calls.length = 0;
  const denied = await request('stranger');
  assert.equal(denied.status, 403);
  assertPrivate(denied);
  assert.equal(calls.some((call) => call.rpc), false);
  assert.deepEqual(calls.at(-1)?.filters, { id: businessId });
});

test('missing businesses and failed/thrown business reads fail before RPC including ADMIN', async () => {
  exists = false;
  assert.equal((await request('admin')).status, 404);
  exists = true;
  lookupError = true;
  assert.equal((await request('owner')).status, 500);
  lookupError = false;
  lookupThrow = true;
  assert.equal((await request('owner')).status, 500);
  assert.equal(calls.some((call) => call.rpc), false);
});

test('UUID and days allowlist validation precede scoped lookup and RPC', async () => {
  for (const days of ['0', '1', '8', '-7', '7.5', '', 'garbage', 'Infinity', 'NaN', 'null']) {
    calls.length = 0;
    const response = await request('owner', `?days=${days}`);
    assert.equal(response.status, 400, `days=${days}`);
    assertPrivate(response);
    assert.equal(calls.some((call) => call.table === 'businesses' || call.rpc), false);
  }
  calls.length = 0;
  assert.equal((await request('owner', '?days=7', 'not-uuid')).status, 400);
  assert.equal(calls.some((call) => call.table === 'businesses' || call.rpc), false);
});

test('7/30/90 coerce to numbers and ignore client ownership arguments', async () => {
  for (const days of [7, 30, 90]) {
    const response = await request('owner', `?days=${days}&owner_id=stranger`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.days, days);
    assert.deepEqual(calls.at(-1), { rpc: 'get_business_telemetry', args: { p_business_id: businessId, p_days: days } });
  }
});

test('numeric string counters convert while returned order/day keys remain untouched', async () => {
  rows = [...sample].reverse().map((row) => ({
    day: row.day, profile_views: String(row.profile_views), qr_scans: String(row.qr_scans),
    whatsapp_clicks: String(row.whatsapp_clicks), directions_clicks: String(row.directions_clicks),
  }));
  const response = await request('owner');
  assert.equal(response.status, 200);
  const result = (await response.json()).data;
  assert.deepEqual(result.series, [...sample].reverse());
  assert.equal(result.summary.conversionRate, 46.2);
});

test('empty array and zero-filled rows remain distinct honest series with zero summary', async () => {
  const summary = { totalViews: 0, totalQrScans: 0, totalWhatsappClicks: 0, totalDirectionsClicks: 0, conversionRate: 0 };
  for (const series of [[], [{ day: '2026-12-06', profile_views: 0, qr_scans: 0, whatsapp_clicks: 0, directions_clicks: 0 }]]) {
    rows = series;
    assert.deepEqual((await (await request('owner')).json()).data, { days: 30, summary, series });
  }
});

test('conversion uses max(views,1), decimal rounding and never clamps over100', async () => {
  for (const [views, whatsapp, directions, expected] of [[0, 2, 1, 300], [3, 1, 0, 33.3], [6, 1, 0, 16.7], [1, 3, 0, 300]]) {
    rows = [{ day: '2026-12-06', profile_views: views, qr_scans: 0, whatsapp_clicks: whatsapp, directions_clicks: directions }];
    const response = await request('owner');
    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.summary.conversionRate, expected);
  }
});

test('null, garbage, negative, fractional and nonfinite counters cannot fabricate zero success', async () => {
  for (const key of ['profile_views', 'qr_scans', 'whatsapp_clicks', 'directions_clicks']) {
    for (const value of [null, undefined, '', '  ', 'garbage', false, [], {}, -1, '-1', 1.2, '1.2', Infinity, 'Infinity', NaN]) {
      rows = [{ ...sample[0], [key]: value }];
      const response = await request('owner');
      assert.equal(response.status, 500, `${key}=${String(value)}`);
      assert.equal((await response.json()).success, false);
    }
  }
});

test('malformed RPC envelope/day and returned/thrown RPC errors fail honestly with no-store', async () => {
  for (const value of [null, undefined, {}, { rows: sample }, [null], [{ ...sample[0], day: null }], [{ ...sample[0], day: 'bad' }]]) {
    rows = value;
    const response = await request('owner');
    assert.equal(response.status, 500);
    assertPrivate(response);
    assert.equal((await response.json()).success, false);
  }
  rows = sample;
  rpcError = true;
  assert.equal((await request('owner')).status, 500);
  rpcError = false;
  rpcThrow = true;
  assert.equal((await request('owner')).status, 500);
});
