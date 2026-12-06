import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFavoritesOperations, emptyFavorites, favoritesSessionKey, ownsFavoritesSession, visibleFavorites } from './favorites-operations';
import type { AuthContextType } from '../types/auth';

const reply = (data: unknown, status = 200) => new Response(JSON.stringify({ success: true, data }), { status });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
function fixture(send: typeof fetch) {
  let current = true;
  let publications = 0;
  const operations = createFavoritesOperations({
    apiBase: 'https://offline.invalid/api/v1', token: 'token-A', send,
    isCurrent: () => current, publish: () => { publications++; },
  });
  return { operations, setCurrent: (value: boolean) => { current = value; }, publications: () => publications };
}

test('authenticated no-store GET validates the exact list and preserves unique membership', async () => {
  const { operations } = fixture(async (url, init) => {
    assert.equal(String(url), 'https://offline.invalid/api/v1/favorites');
    assert.equal(init?.headers && (init.headers as Record<string, string>).Authorization, 'Bearer token-A');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.method, 'GET');
    return reply({ ids: ['one', 'two'], count: 2 });
  });
  await operations.start();
  assert.deepEqual([...operations.snapshot().favoriteIds], ['one', 'two']);
  assert.equal(operations.snapshot().loading, false);
  operations.dispose();
});

test('empty list succeeds; invalid envelopes, non-JSON and HTTP errors are visible and retryable', async () => {
  for (const bad of [
    () => reply({ ids: ['one'], count: 0 }),
    () => reply({ ids: [1], count: 1 }),
    () => new Response('not JSON'),
    () => reply({ ids: [], count: 0 }, 401),
    () => new Response(JSON.stringify({ success: false, data: { ids: [], count: 0 } })),
  ]) {
    let failed = true;
    const { operations } = fixture(async () => failed ? bad() : reply({ ids: [], count: 0 }));
    await operations.start();
    assert.match(operations.snapshot().error!, /consultar/);
    failed = false;
    await operations.load();
    assert.equal(operations.snapshot().error, null);
    assert.equal(operations.snapshot().favoriteIds.size, 0);
    operations.dispose();
  }
});

test('same ID shares one optimistic flip and POST; matching server response is authoritative', async () => {
  const mutation = deferred<Response>();
  let posts = 0;
  const { operations } = fixture(async (url, init) => {
    if (init?.method === 'POST') {
      posts++;
      assert.match(String(url), /\/one\/toggle$/);
      return mutation.promise;
    }
    return reply({ ids: [], count: 0 });
  });
  await operations.start();
  const first = operations.toggle('one');
  assert.equal(operations.toggle('one'), first);
  assert.equal(operations.snapshot().favoriteIds.has('one'), true);
  assert.equal(operations.snapshot().pendingIds.has('one'), true);
  await Promise.resolve();
  assert.equal(posts, 1);
  mutation.resolve(reply({ business_id: 'one', is_favorite: false }));
  await first;
  assert.equal(operations.snapshot().favoriteIds.has('one'), false);
  assert.equal(operations.snapshot().pendingIds.size, 0);
  operations.dispose();
});

test('failed ID rolls back independently, then GET reconciles an uncertain server commit without POST retry', async () => {
  const failed = deferred<Response>();
  const reconciled = deferred<Response>();
  let reads = 0;
  let posts = 0;
  const { operations } = fixture(async (url, init) => {
    if (init?.method !== 'POST') return ++reads === 1
      ? reply({ ids: [], count: 0 }) : reconciled.promise;
    posts++;
    return String(url).includes('/one/') ? failed.promise : reply({ business_id: 'two', is_favorite: true });
  });
  await operations.start();
  const one = operations.toggle('one');
  await operations.toggle('two');
  failed.resolve(reply({ business_id: 'wrong', is_favorite: true }));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(operations.snapshot().favoriteIds.has('one'), false);
  assert.equal(operations.snapshot().favoriteIds.has('two'), true);
  assert.match(operations.snapshot().error!, /actualizar/);
  await operations.toggle('one');
  assert.equal(posts, 2);
  reconciled.resolve(reply({ ids: ['one', 'two'], count: 2 }));
  await one;
  assert.equal(operations.snapshot().favoriteIds.has('one'), true);
  assert.equal(operations.snapshot().uncertainIds.size, 0);
  assert.match(operations.snapshot().error!, /actualizar/);
  operations.dispose();
});

test('failed reconciliation blocks a blind second toggle until a successful GET', async () => {
  let posts = 0;
  let reads = 0;
  let healthy = false;
  const { operations } = fixture(async (_url, init) => {
    if (init?.method === 'POST') { posts++; throw new Error('connection lost'); }
    if (++reads > 1 && !healthy) throw new Error('offline');
    return reply({ ids: [], count: 0 });
  });
  await operations.start();
  await operations.toggle('one');
  await operations.toggle('one');
  assert.equal(posts, 1);
  assert.equal(operations.snapshot().uncertainIds.has('one'), true);
  healthy = true;
  await operations.load();
  assert.equal(operations.snapshot().uncertainIds.size, 0);
  operations.dispose();
});

test('late initial GET cannot overwrite a completed mutation', async () => {
  const read = deferred<Response>();
  const { operations } = fixture(async (_url, init) => init?.method === 'POST'
    ? reply({ business_id: 'one', is_favorite: true }) : read.promise);
  const loading = operations.start();
  await operations.toggle('one');
  read.resolve(reply({ ids: ['other'], count: 1 }));
  await loading;
  assert.deepEqual([...operations.snapshot().favoriteIds].sort(), ['one', 'other']);
  operations.dispose();
});

test('GET during an in-flight mutation preserves optimism even if read started after the flip', async () => {
  const mutation = deferred<Response>();
  const { operations } = fixture(async (_url, init) => init?.method === 'POST'
    ? mutation.promise : reply({ ids: [], count: 0 }));
  await operations.start();
  const saving = operations.toggle('one');
  await operations.load();
  assert.equal(operations.snapshot().favoriteIds.has('one'), true);
  mutation.resolve(reply({ business_id: 'one', is_favorite: true }));
  await saving;
  operations.dispose();
});

test('read started during a mutation cannot replace its completed authoritative value', async () => {
  const mutation = deferred<Response>();
  const read = deferred<Response>();
  let reads = 0;
  const { operations } = fixture(async (_url, init) => init?.method === 'POST' ? mutation.promise
    : ++reads === 1 ? reply({ ids: ['one'], count: 1 }) : read.promise);
  await operations.start();
  const removing = operations.toggle('one');
  const loading = operations.load();
  mutation.resolve(reply({ business_id: 'one', is_favorite: false }));
  await removing;
  read.resolve(reply({ ids: ['one'], count: 1 }));
  await loading;
  assert.equal(operations.snapshot().favoriteIds.has('one'), false);
  operations.dispose();
});

test('account/token change or pending logout invalidates entry and ignored-abort settlements', async () => {
  for (const boundary of ['read', 'mutation']) {
    const delayed = deferred<Response>();
    let calls = 0;
    const f = fixture(async (_url, init) => {
      calls++;
      return boundary === 'read' || init?.method === 'POST'
        ? delayed.promise : reply({ ids: [], count: 0 });
    });
    const loading = f.operations.start();
    if (boundary === 'mutation') await loading;
    const saving = boundary === 'mutation' ? f.operations.toggle('one') : Promise.resolve();
    await Promise.resolve();
    f.setCurrent(false);
    const before = f.publications();
    await f.operations.toggle('other');
    await f.operations.load();
    delayed.resolve(boundary === 'read' ? reply({ ids: ['old'], count: 1 })
      : reply({ business_id: 'one', is_favorite: true }));
    await Promise.all([loading, saving]);
    assert.equal(f.publications(), before);
    assert.equal(calls, boundary === 'read' ? 1 : 2);
    f.operations.dispose();
  }
});

test('disposed owner cannot publish; StrictMode restart owns fresh reads, not old promises', async () => {
  const oldRead = deferred<Response>();
  let calls = 0;
  const f = fixture(async () => ++calls === 1 ? oldRead.promise : reply({ ids: ['fresh'], count: 1 }));
  const old = f.operations.start();
  f.operations.dispose();
  await f.operations.start();
  const before = f.publications();
  oldRead.resolve(reply({ ids: ['old'], count: 1 }));
  await old;
  assert.equal(f.publications(), before);
  assert.deepEqual([...f.operations.snapshot().favoriteIds], ['fresh']);
  f.operations.dispose();
});

test('production identity guard requires user AND token, rejects loading and synchronously sees pending logout', () => {
  let phase: ReturnType<AuthContextType['getLogoutPhase']> = 'idle';
  const auth = {
    user: { id: 'A', name: 'User', email: 'test@example.test', role: 'USER' as const },
    token: 'token-A', isAuthenticated: true, isLoading: false, getLogoutPhase: () => phase,
  };
  const key = favoritesSessionKey(auth);
  assert.ok(ownsFavoritesSession(auth, key));
  assert.equal(ownsFavoritesSession({ ...auth, user: { ...auth.user, id: 'B' } }, key), false);
  assert.equal(ownsFavoritesSession({ ...auth, token: 'token-B' }, key), false);
  assert.equal(ownsFavoritesSession({ ...auth, isLoading: true }, key), false);
  assert.equal(favoritesSessionKey({ ...auth, user: null }), '');
  assert.equal(favoritesSessionKey({ ...auth, token: null }), '');
  phase = 'pending';
  assert.equal(ownsFavoritesSession(auth, key), false);
  phase = 'complete';
  assert.equal(ownsFavoritesSession(auth, key), false);
});

test('production render projection masks ALL previous-user state before effects without remounting children', () => {
  const state = { ...emptyFavorites(), favoriteIds: new Set(['private']), pendingIds: new Set(['private']),
    uncertainIds: new Set(['private']), error: 'Previous error' };
  assert.equal(visibleFavorites('A', { key: 'A', state }), state);
  for (const key of ['B', '']) {
    const masked = visibleFavorites(key, { key: 'A', state });
    assert.equal(masked.favoriteIds.size, 0);
    assert.equal(masked.pendingIds.size, 0);
    assert.equal(masked.uncertainIds.size, 0);
    assert.equal(masked.error, null);
    assert.equal(masked.loading, Boolean(key));
  }
});

test('mutation HTTP/non-JSON/invalid envelopes roll back and reconcile exclusively by GET', async () => {
  for (const mutation of [
    () => reply({}, 401), () => new Response('invalid JSON'), () => reply({ business_id: 'one', is_favorite: 'yes' }),
    () => new Response(JSON.stringify({ success: false })),
  ]) {
    let posts = 0;
    const { operations } = fixture(async (_url, init) => {
      if (init?.method === 'POST') { posts++; return mutation(); }
      return reply({ ids: ['one'], count: 1 });
    });
    await operations.start();
    await operations.toggle('one');
    assert.equal(operations.snapshot().favoriteIds.has('one'), true);
    assert.equal(operations.snapshot().pendingIds.size, 0);
    assert.match(operations.snapshot().error!, /actualizar/);
    assert.equal(posts, 1);
    operations.dispose();
  }
});
