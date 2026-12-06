import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express from 'express';

const userId = 'a1234567-1234-4234-8234-123456789abc';
const otherUserId = 'b1234567-1234-4234-8234-123456789abc';
const businessId = 'c1234567-1234-4234-8234-123456789abc';
const otherBusinessId = 'd1234567-1234-4234-8234-123456789abc';
type Row = { user_id: string; business_id: string; created_at: string };
type Operation = 'select' | 'insert' | 'delete';
type Call = {
  table: string;
  operation: Operation;
  filters: Record<string, unknown>;
  projection?: string;
  order?: { column: string; options: { ascending: boolean } };
  payload?: { user_id: string; business_id: string };
};
const calls: Call[] = [];
let rows: Row[];
let failure: { operation: Operation; throws: boolean } | undefined;
let nullList: boolean;

const database = {
  from(table: string) {
    // Favorites must not add a business eligibility lookup.
    assert.ok(['profiles', 'favorites'].includes(table), `unexpected table: ${table}`);
    const call: Call = { table, operation: 'select', filters: {} };
    calls.push(call);
    const query = {
      select(projection: string) { call.projection = projection; return query; },
      eq(key: string, value: unknown) { call.filters[key] = value; return query; },
      order(column: string, options: { ascending: boolean }) {
        call.order = { column, options };
        return query;
      },
      insert(payload: { user_id: string; business_id: string }) {
        call.operation = 'insert';
        call.payload = payload;
        return query;
      },
      delete() { call.operation = 'delete'; return query; },
      async execute(single = false) {
        if (table === 'profiles') return {
          data: call.filters.id === 'missing-profile' ? null : { id: call.filters.id, role: 'CUSTOMER' },
          error: null,
        };
        if (failure?.operation === call.operation) {
          if (failure.throws) throw new Error('isolated transport failure');
          return { data: null, error: { message: 'isolated database failure' } };
        }
        const matches = rows.filter((row) =>
          Object.entries(call.filters).every(([key, value]) => row[key as keyof Row] === value));
        if (call.operation === 'delete') rows = rows.filter((row) => !matches.includes(row));
        if (call.operation === 'insert') {
          assert.ok(call.payload);
          rows.push({ ...call.payload, created_at: '2026-12-05T12:00:00Z' });
        }
        if (call.order) {
          assert.equal(call.order.column, 'created_at');
          matches.sort((a, b) => call.order?.options.ascending
            ? a.created_at.localeCompare(b.created_at) : b.created_at.localeCompare(a.created_at));
        }
        return { data: single ? matches[0] ?? null : nullList ? null : matches, error: null };
      },
      maybeSingle() { return query.execute(true); },
      single() { return query.execute(true); },
      then(resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) {
        return query.execute().then(resolve, reject);
      },
    };
    return query;
  },
};
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => database,
    getSupabaseAuthAdmin: () => ({
      auth: { getUser: async (token: string) => ({
        data: { user: token === 'invalid' ? null : { id: token } }, error: null,
      }) },
    }),
  },
} as NodeModule;
const envBoundary = require.resolve('../../config/env');
require.cache[envBoundary] = {
  id: envBoundary, filename: envBoundary, loaded: true,
  exports: { env: { NODE_ENV: 'production' }, isDevelopment: false },
} as NodeModule;
const { favoritesRouter } = require('./favorites.routes') as typeof import('./favorites.routes');
const { errorMiddleware } = require('../../middlewares/error.middleware') as typeof import('../../middlewares/error.middleware');
const app = express();
app.use(express.json());
app.use('/api/v1/favorites', favoritesRouter);
app.use(errorMiddleware);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
}));
beforeEach(() => {
  calls.length = 0;
  failure = undefined;
  nullList = false;
  rows = [
    { user_id: userId, business_id: otherBusinessId, created_at: '2026-12-01T00:00:00Z' },
    { user_id: otherUserId, business_id: businessId, created_at: '2026-12-04T00:00:00Z' },
    { user_id: userId, business_id: businessId, created_at: '2026-12-03T00:00:00Z' },
  ];
});
async function request(path = '', method = 'GET', authorization: string | undefined = `Bearer ${userId}`) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/favorites${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: authorization } : {}) },
    ...(method === 'POST' ? { body: JSON.stringify({ user_id: otherUserId, business_id: otherBusinessId }) } : {}),
  });
}
function favoriteCalls() { return calls.filter((call) => call.table === 'favorites'); }

test('both routes authenticate before favorites access, including malformed UUIDs', async () => {
  for (const [path, method] of [['', 'GET'], [`/${businessId}/toggle`, 'POST'], ['/bad/toggle', 'POST']]) {
    for (const auth of ['', 'Basic bad', 'Bearer invalid', 'Bearer missing-profile']) {
      const response = await request(path, method, auth);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).success, false);
      assert.deepEqual(favoriteCalls(), []);
    }
  }
});

test('list returns only authenticated user IDs in descending creation order with exact count', async () => {
  const response = await request(`?user_id=${otherUserId}`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: { ids: [businessId, otherBusinessId], count: 2 } });
  assert.deepEqual(favoriteCalls(), [{
    table: 'favorites', operation: 'select', projection: 'business_id', filters: { user_id: userId },
    order: { column: 'created_at', options: { ascending: false } },
  }]);
});

test('empty and null lists produce an empty IDs array and zero count', async () => {
  rows = rows.filter((row) => row.user_id !== userId);
  for (const useNull of [false, true]) {
    nullList = useNull;
    const response = await request();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: { ids: [], count: 0 } });
  }
});

test('invalid UUID is rejected before favorites lookup or mutation', async () => {
  for (const id of ['bad-id', '123', '00000000-0000-0000-0000-00000000000z']) {
    const response = await request(`/${id}/toggle`, 'POST');
    assert.equal(response.status, 400);
    assert.equal((await response.json()).success, false);
    assert.deepEqual(favoriteCalls(), []);
  }
});

test('toggle deletes only the authenticated pair, preserving other users and businesses', async () => {
  const response = await request(`/${businessId}/toggle`, 'POST');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: { business_id: businessId, is_favorite: false } });
  assert.deepEqual(favoriteCalls(), [
    { table: 'favorites', operation: 'select', projection: 'business_id', filters: { user_id: userId, business_id: businessId } },
    { table: 'favorites', operation: 'delete', filters: { user_id: userId, business_id: businessId } },
  ]);
  assert.deepEqual(rows.map(({ user_id, business_id }) => ({ user_id, business_id })), [
    { user_id: userId, business_id: otherBusinessId },
    { user_id: otherUserId, business_id: businessId },
  ]);
});

test('another user favorite does not prevent insertion; body identity is ignored and repeated toggle removes it', async () => {
  rows = rows.filter((row) => row.user_id !== userId || row.business_id !== businessId);
  const response = await request(`/${businessId}/toggle`, 'POST');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: { business_id: businessId, is_favorite: true } });
  assert.deepEqual(favoriteCalls(), [
    { table: 'favorites', operation: 'select', projection: 'business_id', filters: { user_id: userId, business_id: businessId } },
    { table: 'favorites', operation: 'insert', filters: {}, payload: { user_id: userId, business_id: businessId } },
  ]);
  const second = await request(`/${businessId}/toggle`, 'POST');
  assert.equal(second.status, 200);
  assert.deepEqual(await second.json(), { success: true, data: { business_id: businessId, is_favorite: false } });
  assert.ok(rows.some((row) => row.user_id === otherUserId && row.business_id === businessId));
});

for (const throws of [false, true]) {
  for (const stage of ['list', 'lookup', 'insert', 'delete'] as const) {
    test(`${stage} ${throws ? 'transport rejection' : 'database error'} fails without a successful mutation`, async () => {
      if (stage === 'insert') rows = rows.filter((row) => row.user_id !== userId || row.business_id !== businessId);
      const original = structuredClone(rows);
      failure = { operation: stage === 'list' || stage === 'lookup' ? 'select' : stage, throws };
      const response = stage === 'list' ? await request() : await request(`/${businessId}/toggle`, 'POST');
      assert.equal(response.status, 500);
      assert.equal((await response.json()).success, false);
      assert.deepEqual(rows, original);
      assert.equal(favoriteCalls().length, stage === 'list' || stage === 'lookup' ? 1 : 2);
    });
  }
}
