import assert from 'node:assert/strict';
import test from 'node:test';
import { AUTH_TIMEOUT_MS, LOGOUT_DELAY_MS, createAuthOperations } from './auth-operations';
import type { AuthContextType } from '../types/auth';

const user = { id: 'u1', name: 'Test User', email: 'test@example.test', role: 'USER' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const valid = () => reply({ success: true, data: { user, accessToken: 'new-token' } });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
function fixture(fetcher: typeof fetch = async () => valid(), stored: string | null = null) {
  const state: Pick<AuthContextType, 'user' | 'token' | 'isLoading'> = {
    user: null, token: null, isLoading: true,
  };
  const updates: unknown[] = [];
  const calls: string[] = [];
  let token = stored;
  const storage = {
    getItem: () => token,
    setItem: (_key: string, value: string) => { token = value; },
    removeItem: () => { token = null; },
  };
  const auth = createAuthOperations({
    apiBase: 'http://local.invalid', storage: () => storage, timeoutMs: 25,
    fetch: (url, init) => { calls.push(String(url)); return fetcher(url, init); },
    update: (update) => { updates.push(update); Object.assign(state, update); },
  });
  return { auth, state, updates, storage, calls, stored: () => token };
}

test('default deadline is 8 seconds; absent token makes no request and settles immediately', async () => {
  assert.equal(AUTH_TIMEOUT_MS, 8_000);
  const f = fixture();
  const done = f.auth.restore();
  assert.equal(f.state.isLoading, false);
  await done;
  assert.equal(f.calls.length, 0);
  assert.equal(f.state.user, null);
});

test('restore exposes only a validated profile and does not rewrite persistence', async () => {
  const f = fixture(async (_url, init) => {
    assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer saved');
    assert.equal(init?.cache, 'no-store');
    return valid();
  }, 'saved');
  const done = f.auth.restore();
  assert.equal(f.state.user, null);
  assert.equal(f.state.token, null);
  await done;
  assert.deepEqual(f.state.user, user);
  assert.equal(f.state.token, 'saved');
  assert.equal(f.stored(), 'saved');
  assert.equal(f.state.isLoading, false);
});

test('only explicit invalid-token 401 removes persistence; profile/server failures retain it', async () => {
  for (const [status, message, expected] of [
    [401, 'Invalid or expired token', null],
    [401, 'Profile not found', 'saved'],
    [500, 'Invalid or expired token', 'saved'],
    [403, 'Forbidden', 'saved'],
  ] as const) {
    const f = fixture(async () => reply({ success: false, error: message }, status), 'saved');
    await f.auth.restore();
    assert.equal(f.stored(), expected);
    assert.deepEqual(f.state, { token: null, user: null, isLoading: false });
  }
});

test('network, malformed JSON, and invalid profile preserve token without authenticating', async () => {
  const fetchers: typeof fetch[] = [
    async () => { throw new Error('network'); },
    async () => new Response('{'),
    async () => reply({ success: true, data: { user: { id: 'only-id' } } }),
    async () => reply(null),
  ];
  for (const fetcher of fetchers) {
    const f = fixture(fetcher, 'saved');
    await f.auth.restore();
    assert.equal(f.stored(), 'saved');
    assert.deepEqual(f.state, { token: null, user: null, isLoading: false });
  }
});

test('fetch and body deadlines settle even when the dependency ignores abort', { timeout: 2_000 }, async () => {
  for (const body of [false, true]) {
    const never = new Promise<Response>(() => {});
    let signal: AbortSignal | null | undefined;
    const f = fixture(async (_url, init) => {
      signal = init?.signal;
      return body ? { json: () => new Promise(() => {}) } as Response : never;
    }, 'saved');
    await f.auth.restore();
    assert.equal(signal?.aborted, true);
    assert.equal(f.state.isLoading, false);
    assert.equal(f.state.user, null);
    assert.equal(f.stored(), 'saved');
  }
});

test('storage read failure settles without fetch; invalid removal failure cannot escape', async () => {
  const unreadable = fixture();
  unreadable.storage.getItem = () => { throw new Error('blocked'); };
  await unreadable.auth.restore();
  assert.equal(unreadable.calls.length, 0);
  assert.equal(unreadable.state.isLoading, false);
  const f = fixture(async () => reply({ message: 'Invalid or expired token' }, 401), 'saved');
  f.storage.removeItem = () => { throw new Error('blocked'); };
  await f.auth.restore();
  assert.equal(f.state.isLoading, false);
  assert.equal(f.state.user, null);
});

test('storage set failure permits session-only login and attempts to discard old persistence', async () => {
  const f = fixture(undefined, 'old-account');
  f.storage.setItem = () => { throw new Error('quota'); };
  assert.deepEqual(await f.auth.login('email', 'password'), { success: true });
  assert.equal(f.state.token, 'new-token');
  assert.equal(f.stored(), null);
  assert.equal(f.state.isLoading, false);
});

test('logout clears memory/loading despite storage failure and ignores late restore', async () => {
  const late = deferred<Response>();
  const f = fixture(async () => late.promise, 'saved');
  const restore = f.auth.restore();
  f.storage.removeItem = () => { throw new Error('blocked'); };
  const logout = f.auth.logout();
  const count = f.updates.length;
  await restore;
  late.resolve(valid());
  await new Promise((done) => setImmediate(done));
  assert.equal(f.updates.length, count);
  await logout;
  assert.deepEqual(f.state, { token: null, user: null, isLoading: false });
});

test('new login supersedes restore without stale finalizers clearing loading or persistence', async () => {
  const old = deferred<Response>();
  const newer = deferred<Response>();
  const f = fixture(async (url) => String(url).endsWith('/me') ? old.promise : newer.promise, 'saved');
  const restore = f.auth.restore();
  const login = f.auth.login('email', 'password');
  await restore;
  old.resolve(reply({ message: 'Invalid or expired token' }, 401));
  await new Promise((done) => setImmediate(done));
  assert.equal(f.state.isLoading, true);
  assert.equal(f.stored(), 'saved');
  newer.resolve(valid());
  assert.deepEqual(await login, { success: true });
  assert.equal(f.state.token, 'new-token');
});

test('competing logins and logout cannot publish stale success or storage writes', async () => {
  const old = deferred<Response>();
  const newer = deferred<Response>();
  let calls = 0;
  const f = fixture(async () => ++calls === 1 ? old.promise : newer.promise);
  const first = f.auth.login('first', 'password');
  const second = f.auth.login('second', 'password');
  assert.equal((await first).success, false);
  assert.equal(f.state.isLoading, true);
  const logout = f.auth.logout();
  assert.equal((await second).success, false);
  old.resolve(valid());
  newer.resolve(valid());
  await new Promise((done) => setImmediate(done));
  assert.equal(f.stored(), null);
  assert.equal(f.state.user, null);
  await logout;
});

test('dispose cancels ignored body reads; Strict Mode-style setup obtains a new owner', async () => {
  const body = deferred<unknown>();
  let calls = 0;
  const f = fixture(async () => ++calls === 1 ? { json: () => body.promise } as Response : valid(), 'saved');
  const first = f.auth.restore();
  await Promise.resolve();
  f.auth.dispose();
  const count = f.updates.length;
  await first;
  assert.equal(f.updates.length, count);
  await f.auth.restore();
  body.resolve({ success: false, message: 'Invalid or expired token' });
  await new Promise((done) => setImmediate(done));
  assert.equal(f.state.token, 'saved');
  assert.equal(f.stored(), 'saved');
  assert.equal(f.state.isLoading, false);
});

test('registration auto-login retains one loading owner and is cancellable between requests', async () => {
  const loginReply = deferred<Response>();
  const loginStarted = deferred<void>();
  const f = fixture(async (url) => {
    if (String(url).endsWith('/register')) return reply({ success: true });
    loginStarted.resolve();
    return loginReply.promise;
  });
  const registration = f.auth.register('name', 'email', 'password');
  await loginStarted.promise;
  assert.equal(f.state.isLoading, true);
  assert.equal(f.calls.length, 2);
  loginReply.resolve(valid());
  assert.deepEqual(await registration, { success: true });
  assert.equal(f.state.isLoading, false);
  assert.equal(f.state.token, 'new-token');

  const late = deferred<Response>();
  const cancelled = fixture(async () => late.promise);
  const pending = cancelled.auth.register('name', 'email', 'password');
  const logout = cancelled.auth.logout();
  assert.equal((await pending).success, false);
  late.resolve(reply({ success: true }));
  await new Promise((done) => setImmediate(done));
  assert.equal(cancelled.calls.length, 1);
  await logout;
});

test('login/register failures and deadlines preserve return contracts and finish loading', async () => {
  for (const action of ['login', 'register'] as const) {
    const f = fixture(async () => new Promise(() => {}));
    const result = action === 'login'
      ? await f.auth.login('email', 'password')
      : await f.auth.register('name', 'email', 'password');
    assert.equal(result.success, false);
    assert.equal(typeof result.error, 'string');
    assert.equal(f.state.isLoading, false);
    assert.equal(f.state.user, null);
  }
});

test('invalid login payload and explicit registration failure never authenticate or persist', async () => {
  const invalid = fixture(async () => reply({ success: true, data: { accessToken: 'bad', user: {} } }));
  assert.equal((await invalid.auth.login('email', 'password')).success, false);
  assert.equal(invalid.state.user, null);
  assert.equal(invalid.stored(), null);
  const rejected = fixture(async () => reply({ success: false }, 400));
  const result = await rejected.auth.register('name', 'email', 'password');
  assert.deepEqual(result, { success: false, error: 'No fue posible completar el registro.' });
  assert.equal(rejected.calls.length, 1);
  assert.equal(rejected.state.isLoading, false);
});

test('throwing storage getter cannot break restore, session-only login, or logout', async () => {
  let state: Record<string, unknown> = {};
  const auth = createAuthOperations({
    apiBase: 'http://local.invalid',
    fetch: async () => valid(),
    storage: () => { throw new Error('SecurityError'); },
    update: (update) => { state = { ...state, ...update }; },
  });
  await auth.restore();
  assert.equal(state.isLoading, false);
  assert.equal((await auth.login('email', 'password')).success, true);
  assert.equal(state.token, 'new-token');
  await auth.logout();
  assert.deepEqual(state, { user: null, token: null, isLoading: false });
});

test('successful request clears deadline timer rather than aborting its completed signal later', async () => {
  let signal: AbortSignal | null | undefined;
  const f = fixture(async (_url, init) => { signal = init?.signal; return valid(); }, 'saved');
  await f.auth.restore();
  await new Promise((done) => setTimeout(done, 50));
  assert.equal(signal?.aborted, false);
  assert.equal(f.state.token, 'saved');
});

test('logout retains session through 599ms, coalesces activation, then clears once', async (t) => {
  const f = fixture();
  await f.auth.login('email', 'password');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(LOGOUT_DELAY_MS, 600);
  const logout = f.auth.logout();
  assert.equal(f.auth.logout(), logout);
  assert.equal(f.auth.getLogoutPhase(), 'pending');
  const updates = f.updates.length;
  t.mock.timers.tick(599);
  assert.equal(f.state.token, 'new-token');
  assert.equal(f.stored(), 'new-token');
  assert.deepEqual(f.state.user, user);
  t.mock.timers.tick(1);
  await logout;
  assert.equal(f.updates.length, updates + 1);
  assert.deepEqual(f.state, { user: null, token: null, isLoading: false });
  assert.equal(f.stored(), null);
  assert.equal(f.auth.getLogoutPhase(), 'complete');
  f.auth.acknowledgeLogout();
  assert.equal(f.auth.getLogoutPhase(), 'idle');
});

test('new auth or disposal invalidates delayed logout, settles its caller and cleans its timer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const action of ['login', 'restore', 'register', 'dispose'] as const) {
    const f = fixture(undefined, 'saved');
    await f.auth.restore();
    const logout = f.auth.logout();
    const cancelled = assert.rejects(logout, /Logout cancelled/);
    if (action === 'login') await f.auth.login('email', 'password');
    if (action === 'restore') await f.auth.restore();
    if (action === 'register') await f.auth.register('name', 'email', 'password');
    if (action === 'dispose') { f.auth.dispose(); await f.auth.restore(); }
    await cancelled;
    const updates = f.updates.length;
    const stored = f.stored();
    t.mock.timers.tick(600);
    assert.equal(f.updates.length, updates);
    assert.equal(f.stored(), stored);
    assert.ok(f.state.user);
    assert.equal(f.auth.getLogoutPhase(), 'idle');
  }
});

test('logout cancellation of in-flight requests is immediate, not delayed with session clearing', async (t) => {
  let signal: AbortSignal | null | undefined;
  const f = fixture(async (_url, init) => { signal = init?.signal; return new Promise(() => {}); }, 'saved');
  const restore = f.auth.restore();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const logout = f.auth.logout();
  assert.equal(signal?.aborted, true);
  await restore;
  assert.equal(f.stored(), 'saved');
  t.mock.timers.tick(600);
  await logout;
  assert.equal(f.stored(), null);
});
