import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express, { type ErrorRequestHandler } from 'express';
import { nearbyBusinessesQuerySchema } from './business.validation';

const categoryId = 'c1234567-1234-4234-8234-123456789abc';
type Args = Record<string, unknown>;
const rpcCalls: { name: string; args: Args }[] = [];
let tableCalls = 0;
let authCalls = 0;
let result: unknown;
let rpcError: { code: string; message: string } | null;
let transportFailure = false;

// Replace the boundary before importing routes: never create a real Supabase client.
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => ({
      from() {
        tableCalls++;
        throw new Error('Nearby must not query tables, details, or gallery');
      },
      async rpc(name: string, args: Args) {
        rpcCalls.push({ name, args });
        if (transportFailure) throw new Error('isolated transport failure');
        return { data: result, error: rpcError };
      },
    }),
    getSupabaseAuthAdmin: () => {
      authCalls++;
      throw new Error('Nearby must not authenticate');
    },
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
  rpcCalls.length = 0;
  tableCalls = 0;
  authCalls = 0;
  result = [{ distance_meters: 0 }, { distance_meters: 25 }];
  rpcError = null;
  transportFailure = false;
});

async function request(query: string) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  rpcCalls.length = 0;
  const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/businesses/nearby${query}`);
  assert.equal(tableCalls, 0, 'no slug/detail/gallery/table effects');
  assert.equal(authCalls, 0, 'public endpoint');
  return response;
}

function expectedArgs(lat: number, lng: number): Args {
  return { user_lat: lat, user_lng: lng, radius_meters: null, p_category_id: null, p_search: null };
}

test('public nearby route precedes slug and sends exactly five typed arguments with null defaults', async () => {
  const response = await request('?lat=0&lng=0');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: result });
  assert.deepEqual(rpcCalls, [{ name: 'get_nearby_businesses', args: expectedArgs(0, 0) }]);
});

test('inclusive coordinate boundaries, decimals, and kilometer conversion reach the RPC', async () => {
  for (const [lat, lng] of [[-90, -180], [90, 180], [-12.25, 73.5]]) {
    const response = await request(`?lat=${lat}&lng=${lng}&radiusKm=1.25&categoryId=${categoryId}&search=coffee`);
    assert.equal(response.status, 200);
    assert.deepEqual(rpcCalls, [{ name: 'get_nearby_businesses', args: {
      user_lat: lat, user_lng: lng, radius_meters: 1250, p_category_id: categoryId, p_search: 'coffee',
    } }]);
  }
});

test('empty search becomes null but whitespace and surrounding spaces are preserved', async () => {
  for (const [search, expected] of [['', null], ['   ', '   '], [' coffee ', ' coffee ']] as const) {
    assert.equal((await request(`?lat=0&lng=0&search=${encodeURIComponent(search)}`)).status, 200);
    assert.deepEqual(rpcCalls[0].args, { ...expectedArgs(0, 0), p_search: expected });
  }
});

test('success preserves raw data including null, order, duplicates, and opaque runtime fields', async () => {
  for (const data of [null, [], [{ distance_meters: 20 }, { distance_meters: 20 }, { distance_meters: 70 }],
    [{ distance_meters: 70, opaque_fixture: { untouched: true } }, { distance_meters: 1 }]]) {
    result = data;
    const response = await request('?lat=0&lng=0');
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data });
    assert.equal(rpcCalls.length, 1);
  }
});

test('nearby preserves every deployed active-drop field without table enrichment', async () => {
  result = [
    { distance_meters: 0, has_active_drop: true, active_drop_title: 'Today only',
      active_drop_expires_at: '2026-11-30T12:00:00Z' },
    { distance_meters: 1, has_active_drop: false, active_drop_title: null, active_drop_expires_at: null },
  ];
  const response = await request('?lat=0&lng=0');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: result });
  assert.equal(rpcCalls.length, 1);
});

test('requested Number coercion accepts blanks, whitespace, hexadecimal, scientific and singleton arrays', async () => {
  for (const [query, lat, lng] of [
    ['lat=&lng=%20', 0, 0],
    ['lat=0x10&lng=1.8e2', 16, 180],
    ['lat[]=12&lng[]=34', 12, 34],
    ['lat[]=0&lng=0&radiusKm[]=2', 0, 0],
  ] as const) {
    assert.equal((await request(`?${query}`)).status, 200, query);
    assert.deepEqual(rpcCalls[0].args, { ...expectedArgs(lat, lng), radius_meters: query.includes('radiusKm') ? 2000 : null });
  }
  for (const value of [null, false, [], ['0'], true]) {
    const parsed = nearbyBusinessesQuerySchema.parse({ lat: value, lng: value });
    assert.equal(parsed.lat, value === true ? 1 : 0);
    assert.equal(parsed.lng, value === true ? 1 : 0);
  }
});

test('missing, malformed, out-of-range, nonfinite and noncoercible coordinates fail before RPC', async () => {
  const invalid = ['', '?lng=0', '?lat=0'];
  for (const key of ['lat', 'lng']) {
    const other = key === 'lat' ? 'lng' : 'lat';
    const limit = key === 'lat' ? 90 : 180;
    for (const value of ['bad', 'NaN', 'Infinity', '-Infinity', '1e309', '12abc', '1,2', String(limit + 0.1), String(-limit - 0.1)]) {
      invalid.push(`?${key}=${encodeURIComponent(value)}&${other}=0`);
    }
    invalid.push(`?${key}=0&${key}=1&${other}=0`, `?${key}[x]=0&${other}=0`);
  }
  for (const query of invalid) {
    const response = await request(query);
    assert.equal(response.status, 400, query);
    assert.equal((await response.json()).success, false);
    assert.equal(rpcCalls.length, 0, query);
  }
});

test('invalid optional filters and nonpositive or invalid radius fail before RPC', async () => {
  const invalid = ['categoryId=', 'categoryId=bad', 'categoryId=%20',
    `categoryId=${categoryId}&categoryId=${categoryId}`, `categoryId[]=${categoryId}`, `categoryId[x]=${categoryId}`,
    'search=a&search=b', 'search[]=a', 'search[x]=a',
    'radiusKm=', 'radiusKm=%20', 'radiusKm=0', 'radiusKm=-1', 'radiusKm=bad',
    'radiusKm=NaN', 'radiusKm=Infinity', 'radiusKm=-Infinity', 'radiusKm=1e309',
    'radiusKm=1&radiusKm=2', 'radiusKm[x]=1'];
  for (const suffix of invalid) {
    const response = await request(`?lat=0&lng=0&${suffix}`);
    assert.equal(response.status, 400, suffix);
    assert.equal((await response.json()).success, false);
    assert.equal(rpcCalls.length, 0, suffix);
  }
});

test('RPC errors including unavailable function and rejected transport preserve failure semantics', async () => {
  for (const code of ['XX000', 'PGRST202']) {
    rpcError = { code, message: 'isolated RPC failure' };
    result = [{ distance_meters: 0 }];
    const response = await request('?lat=0&lng=0');
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { success: false, error: 'isolated RPC failure' });
    assert.equal(rpcCalls.length, 1);
  }
  rpcError = null;
  transportFailure = true;
  const response = await request('?lat=0&lng=0');
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { success: false, error: 'isolated transport failure' });
  assert.equal(rpcCalls.length, 1);
});
