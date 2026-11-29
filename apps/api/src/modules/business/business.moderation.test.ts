import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import express, { type ErrorRequestHandler } from 'express';
import type { AddressInfo } from 'node:net';

// Replace the Supabase boundary before loading routes: no env, secrets, or network clients.
const calls: { table: string; select?: string; filters: Record<string, unknown> }[] = [];
let databaseError = false;
const database = {
  from(table: string) {
    const call = { table, filters: {} } as (typeof calls)[number];
    calls.push(call);
    const query = {
      select(value: string) { call.select = value; return query; },
      eq(key: string, value: unknown) { call.filters[key] = value; return query; },
      in(key: string, value: unknown[]) { call.filters[key] = value; return query; },
      gt(key: string, value: unknown) { call.filters[`${key}>`] = value; return query; },
      single: async () => ({ data: { id: 'admin', role: call.filters.id }, error: null }),
      order() { return query; },
      then(resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) {
        return Promise.resolve({
          data: table === 'business_drops' ? [] : [{ id: 'business', status: call.filters.status }],
          error: databaseError ? { message: 'isolated database failure' } : null,
        }).then(resolve, reject);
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
    getSupabaseAuthAdmin: () => ({ auth: { getUser: async (token: string) => ({
      data: { user: token === 'invalid' ? null : { id: token } }, error: null,
    }) } }),
  },
} as NodeModule;

const { businessRouter } = require('./business.routes') as typeof import('./business.routes');
const app = express();
app.use('/businesses', businessRouter);
app.use(((error, _req, res, _next) => {
  res.status(error.statusCode ?? 500).json({ success: false, error: error.message });
}) as ErrorRequestHandler);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

async function request(query: string, token?: string) {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  calls.length = 0;
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/businesses${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

test('explicit statuses require authentication, including approved and malformed inputs', async () => {
  for (const query of ['?status=PENDING', '?status=APPROVED', '?status=', '?status=bad', '?status[]=PENDING']) {
    assert.equal((await request(query)).status, 401);
    assert.equal(calls.length, 0);
  }
  assert.equal((await request('?status=PENDING', 'invalid')).status, 401);
  assert.equal((await request('?status=APPROVED', 'USER')).status, 403);
  assert.equal(calls.some((call) => call.table === 'businesses'), false);
});

test('admin listing validates status after authorization and keeps owner projection private', async () => {
  for (const status of ['PENDING', 'APPROVED', 'REJECTED']) {
    const response = await request(`?status=${status}`, 'ADMIN');
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /private, no-store/);
    assert.match(response.headers.get('vary') ?? '', /Authorization/);
    assert.equal((await response.json()).data[0].status, status);
    const call = calls.find((entry) => entry.table === 'businesses');
    assert.equal(call?.filters.status, status);
    assert.equal(call?.select, '*, category:categories(*), owner:profiles!businesses_owner_id_fkey(name,email)');
  }
  for (const query of ['?status=', '?status=bad', '?status=PENDING&status=APPROVED', '?status[x]=PENDING']) {
    assert.equal((await request(query, 'ADMIN')).status, 400);
    assert.equal(calls.some((call) => call.table === 'businesses'), false);
  }
});

test('no-status public category listing stays approved-only without owner projection', async () => {
  const category = 'a1234567-1234-4234-8234-123456789abc';
  assert.equal((await request(`?categoryId=${category}`)).status, 200);
  assert.deepEqual(calls.filter((call) => call.table === 'businesses'), [{ table: 'businesses', select: '*, category:categories(*)', filters: {
    status: 'APPROVED', category_id: category,
  } }]);
  assert.equal(calls.filter((call) => call.table === 'business_drops').length, 1);
  assert.equal((await request('?categoryId=bad')).status, 400);
});

test('database errors are not represented as a successful empty queue', async () => {
  databaseError = true;
  try {
    const response = await request('?status=PENDING', 'ADMIN');
    assert.equal(response.status, 500);
    assert.equal((await response.json()).success, false);
  } finally {
    databaseError = false;
  }
});
