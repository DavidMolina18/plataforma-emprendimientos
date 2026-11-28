import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { searchQuerySchema } from './search.validation';

type Result = { data: unknown; error: { message: string } | null };
type Operation = 'businesses' | 'categories';
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const calls: { method: string; args: unknown[] }[] = [];
let results: Record<Operation, Result>;
let rejected: Operation | undefined;
let held = false;
let gates: Record<Operation, ReturnType<typeof deferred<Result>>>;
let started: Record<Operation, ReturnType<typeof deferred<void>>>;
let completed: Operation[];
let adminCalls = 0;
let authCalls = 0;

// Lazy thenables model PostgREST: construction alone is not proof of concurrency.
function operation(name: Operation): PromiseLike<Result> {
  return {
    then(onfulfilled, onrejected) {
      started[name].resolve();
      const promise = rejected === name
        ? Promise.reject(new Error(`${name} transport failure`))
        : held ? gates[name].promise : Promise.resolve(results[name]);
      return promise.then((result) => {
        completed.push(name);
        return result;
      }).then(onfulfilled, onrejected);
    },
  };
}

const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin: () => {
      adminCalls++;
      return {
        rpc(...args: unknown[]) {
          calls.push({ method: 'rpc', args });
          return operation('businesses');
        },
        from(...args: unknown[]) {
          calls.push({ method: 'from', args });
          assert.deepEqual(args, ['categories'], 'no business-table/detail fallback');
          return {
            select(...args: unknown[]) {
              calls.push({ method: 'select', args });
              return {
                ilike(...args: unknown[]) {
                  calls.push({ method: 'ilike', args });
                  return {
                    limit(...args: unknown[]) {
                      calls.push({ method: 'limit', args });
                      return operation('categories');
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
    getSupabaseAuthAdmin() {
      authCalls++;
      throw new Error('Search must remain public');
    },
  },
} as NodeModule;

// Exercise the production error boundary without loading environment or credentials.
const envBoundary = require.resolve('../../config/env');
require.cache[envBoundary] = {
  id: envBoundary, filename: envBoundary, loaded: true,
  exports: { env: { NODE_ENV: 'production' }, isDevelopment: false },
} as NodeModule;
const { searchRouter } = require('./search.routes') as typeof import('./search.routes');
const { businessRouter } = require('../business/business.routes') as typeof import('../business/business.routes');
const { errorMiddleware } = require('../../middlewares/error.middleware') as typeof import('../../middlewares/error.middleware');
const app = express();
app.use('/api/v1/businesses', businessRouter);
app.use('/api/v1/search', searchRouter);
app.use(errorMiddleware);
const server = app.listen(0, '127.0.0.1');
after(() => new Promise<void>((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve());
}));

beforeEach(() => {
  calls.length = 0;
  adminCalls = 0;
  authCalls = 0;
  rejected = undefined;
  held = false;
  completed = [];
  gates = { businesses: deferred<Result>(), categories: deferred<Result>() };
  started = { businesses: deferred<void>(), categories: deferred<void>() };
  results = {
    businesses: { data: [{ opaque: { fixture: true } }, { opaque: 'second' }], error: null },
    categories: { data: [{ id: 'fixture-id', name: 'Coffee', slug: 'coffee' }], error: null },
  };
});

async function request(query = '?q=coffee') {
  if (!server.listening) await new Promise<void>((resolve) => server.once('listening', resolve));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/search${query}`);
}
function expectedCalls(q: string, limit = 8) {
  return [
    { method: 'rpc', args: ['search_businesses_spotlight', { p_query: q, p_limit: limit }] },
    { method: 'from', args: ['categories'] },
    { method: 'select', args: ['id, name, slug'] },
    { method: 'ilike', args: ['name', `%${q}%`] },
    { method: 'limit', args: [4] },
  ];
}

test('public global route trims input, defaults limit and sends exact independent queries', async () => {
  const response = await request('?q=%20%20coffee%20%20');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true, data: { businesses: results.businesses.data, categories: results.categories.data },
  });
  assert.deepEqual(calls, expectedCalls('coffee'));
  assert.equal(adminCalls, 1);
  assert.equal(authCalls, 0);
});

test('inclusive query/limit boundaries and wildcard patterns reach the database unchanged', async () => {
  for (const [q, limit] of [['ab', 1], ['a'.repeat(80), 20], ['%_', 2]] as const) {
    calls.length = 0;
    const response = await request(`?q=${encodeURIComponent(q)}&limit=${limit}`);
    assert.equal(response.status, 200);
    assert.deepEqual(calls, expectedCalls(q, limit));
  }
});

test('missing, short, excessive, repeated and structured q fail before any database access', async () => {
  for (const query of ['', '?q=', '?q=%20%20', '?q=a', `?q=${'a'.repeat(81)}`,
    '?q=ab&q=cd', '?q[]=ab', '?q[x]=ab']) {
    const response = await request(query);
    assert.equal(response.status, 400, query);
    assert.equal((await response.json()).success, false);
    assert.deepEqual(calls, []);
    assert.equal(adminCalls, 0);
  }
});

test('minimum-length validation preserves the exact requested Spanish message', async () => {
  const response = await request('?q=%20a%20');
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    success: false, error: 'Validation failed: q: La búsqueda requiere al menos 2 caracteres',
  });
});

test('invalid limit values fail before database access', async () => {
  for (const suffix of ['limit=0', 'limit=-1', 'limit=', 'limit=%20', 'limit=1.5', 'limit=21',
    'limit=bad', 'limit=NaN', 'limit=Infinity', 'limit=-Infinity', 'limit=1e309',
    'limit=1&limit=2', 'limit[x]=1']) {
    const response = await request(`?q=ab&${suffix}`);
    assert.equal(response.status, 400, suffix);
    assert.equal((await response.json()).success, false);
    assert.equal(adminCalls, 0);
    assert.deepEqual(calls, []);
  }
});

test('exact Number coercion permits scientific, hex and singleton-array limits', async () => {
  for (const [query, limit] of [['limit=1e1', 10], ['limit=0x10', 16], ['limit[]=2', 2]] as const) {
    calls.length = 0;
    assert.equal((await request(`?q=ab&${query}`)).status, 200);
    assert.deepEqual(calls, expectedCalls('ab', limit));
  }
  assert.equal(searchQuerySchema.parse({ q: ' ab ', limit: true }).limit, 1);
  assert.equal(searchQuerySchema.parse({ q: 'ab' }).limit, 8);
  assert.equal(searchQuerySchema.safeParse({ q: 'ab', limit: null }).success, false);
});

test('successful output preserves business order, duplicates and unknown nested fields', async () => {
  const data = [{ opaque: 'last' }, { arbitrary: [1, { kept: true }] }, { opaque: 'last' }];
  results.businesses.data = data;
  const response = await request();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true, data: { businesses: data, categories: results.categories.data },
  });
});

test('empty and independently null results normalize to arrays', async () => {
  for (const [businesses, categories] of [[[], []], [null, []], [[], null], [null, null]]) {
    results.businesses.data = businesses;
    results.categories.data = categories;
    const response = await request();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true, data: { businesses: [], categories: [] } });
  }
});

for (const first of ['businesses', 'categories'] as const) {
  test(`both lazy queries start before either completes; ${first} resolves first`, { timeout: 5000 }, async (t) => {
    held = true;
    t.after(() => {
      gates.businesses.resolve(results.businesses);
      gates.categories.resolve(results.categories);
    });
    const pending = request();
    await Promise.all([started.businesses.promise, started.categories.promise]);
    assert.deepEqual(completed, [], 'neither result released before both operations started');
    gates[first].resolve(results[first]);
    await gates[first].promise;
    const second = first === 'businesses' ? 'categories' : 'businesses';
    gates[second].resolve(results[second]);
    const response = await pending;
    assert.equal(response.status, 200);
    assert.deepEqual(completed, [first, second]);
    assert.deepEqual(await response.json(), {
      success: true, data: { businesses: results.businesses.data, categories: results.categories.data },
    });
    assert.deepEqual(calls, expectedCalls('coffee'));
  });
}

test('either database response error produces the existing operational failure, never partial data', async () => {
  for (const name of ['businesses', 'categories'] as const) {
    results.businesses.error = null;
    results.categories.error = null;
    results[name].error = { message: `${name} query failure` };
    const response = await request();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { success: false, error: `${name} query failure` });
  }
});

test('either rejected operation reaches the production error boundary without partial data', async () => {
  for (const name of ['businesses', 'categories'] as const) {
    rejected = name;
    const response = await request();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { success: false, error: 'Internal server error' });
  }
});
