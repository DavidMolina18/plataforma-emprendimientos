import assert from 'node:assert/strict';
import test from 'node:test';
import {
  businessSearchHref, categorySearchHref, clearRecent, createSpotlightSearch, emptySpotlight,
  normalizeRecent, parseSpotlight, readRecent, RECENT_SEARCHES_KEY, rememberSearch, safeSpotlightImage,
  validSearch, type SpotlightState,
} from './spotlight-search';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const body = (name = 'Tienda') => ({ success: true, data: { businesses: [{ name, slug: name }], categories: [] } });
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function harness() {
  let now = 0;
  let id = 0;
  const timers = new Map<number, { at: number; callback: () => void }>();
  const requests: { url: string; init: RequestInit; response: ReturnType<typeof deferred<Response>> }[] = [];
  let state = emptySpotlight();
  const states: SpotlightState[] = [];
  const session = createSpotlightSearch((next) => { state = next; states.push(next); }, {
    schedule(callback, delay) {
      const key = ++id;
      timers.set(key, { at: now + delay, callback });
      return key as unknown as ReturnType<typeof setTimeout>;
    },
    unschedule(timer) { timers.delete(timer as unknown as number); },
    send: (async (url: string | URL | Request, init: RequestInit) => {
      const response = deferred<Response>();
      requests.push({ url: String(url), init, response });
      return response.promise;
    }) as typeof fetch,
  });
  return { session, requests, states, get state() { return state; }, tick(ms: number) {
    now += ms;
    for (const [key, timer] of timers) if (timer.at <= now) { timers.delete(key); timer.callback(); }
  } };
}

test('query bounds trim and debounce exactly 250ms with public encoded request', async () => {
  for (const query of ['', ' ', 'x', 'x'.repeat(81)]) assert.equal(validSearch(query), false);
  for (const query of [' xx ', 'x'.repeat(80)]) assert.equal(validSearch(query), true);
  const h = harness();
  h.session.update(' a & ñ ');
  h.tick(249);
  assert.equal(h.requests.length, 0);
  assert.equal(h.state.loading, true);
  h.tick(1);
  const request = h.requests[0]!;
  const url = new URL(request.url);
  assert.equal(url.pathname, '/api/v1/search');
  assert.equal(url.searchParams.get('q'), 'a & ñ');
  assert.equal(url.searchParams.get('limit'), '8');
  assert.equal(request.init.credentials, 'omit');
  assert.deepEqual(request.init.headers, { Accept: 'application/json' });
  request.response.resolve(new Response(JSON.stringify(body())));
  await flush();
  assert.equal(h.state.businesses[0]?.name, 'Tienda');
  assert.equal(h.state.loading, false);
});

test('edits invalidate immediately, clear selectable rows and cancel pending debounce', async () => {
  const h = harness();
  h.session.update('old'); h.tick(250);
  h.session.update('new');
  assert.equal(h.requests[0]!.init.signal?.aborted, true);
  h.requests[0]!.response.resolve(new Response(JSON.stringify(body('Old'))));
  await flush();
  assert.deepEqual(h.state.businesses, []);
  assert.equal(h.state.loading, true);
  h.tick(249); assert.equal(h.requests.length, 1);
  h.session.update('x'); h.tick(1000);
  assert.equal(h.requests.length, 1);
  assert.deepEqual(h.state, emptySpotlight());
});

test('late JSON, failure and disposal cannot publish over newer input', async () => {
  const h = harness();
  const json = deferred<unknown>();
  h.session.update('old'); h.tick(250);
  h.requests[0]!.response.resolve({ ok: true, json: () => json.promise } as Response);
  await flush();
  h.session.update('new'); h.tick(250);
  h.requests[1]!.response.resolve(new Response(JSON.stringify(body('New'))));
  await flush();
  json.resolve(body('Old')); await flush();
  assert.equal(h.state.businesses[0]?.name, 'New');
  h.session.update('next'); h.tick(250);
  h.session.dispose();
  const count = h.states.length;
  h.requests[2]!.response.reject(new Error('late'));
  await flush();
  h.session.update('ignored'); h.tick(1000);
  assert.equal(h.states.length, count);
  assert.equal(h.requests[2]!.init.signal?.aborted, true);
  const reopened = harness();
  reopened.session.update('again'); reopened.tick(250);
  assert.equal(reopened.requests.length, 1);
});

test('HTTP, malformed JSON/envelopes and rejected requests settle owned loading with error', async () => {
  for (const reply of [
    () => new Response('', { status: 500 }),
    () => new Response('not json'),
    () => new Response(JSON.stringify({ success: true, data: {} })),
    () => new Response(JSON.stringify({ success: false, data: { businesses: [], categories: [] } })),
    () => null,
  ]) {
    const h = harness();
    h.session.update('test'); h.tick(250);
    const response = reply();
    if (response) h.requests[0]!.response.resolve(response);
    else h.requests[0]!.response.reject(new Error('network'));
    await flush();
    assert.equal(h.state.loading, false);
    assert.ok(h.state.error);
    assert.deepEqual(h.state.businesses, []);
  }
});

test('obsolete rejection cannot clear new loading; short input and disposal cancel scheduled work', async () => {
  const h = harness();
  h.session.update('old'); h.tick(250);
  h.session.update('new');
  h.requests[0]!.response.reject(new Error('obsolete'));
  await flush();
  assert.equal(h.state.loading, true);
  assert.equal(h.state.error, null);
  h.session.update('   ');
  h.tick(250);
  assert.equal(h.requests.length, 1);
  h.session.update('valid');
  h.session.dispose();
  h.tick(250);
  assert.equal(h.requests.length, 1);
});

test('default browser timer adapter retains host receivers through update and cleanup', () => {
  const originalSet = globalThis.setTimeout;
  const originalClear = globalThis.clearTimeout;
  let scheduled = 0;
  let cleared = 0;
  try {
    Reflect.set(globalThis, 'setTimeout', function (this: unknown) {
      assert.equal(this, globalThis);
      scheduled++;
      return scheduled;
    });
    Reflect.set(globalThis, 'clearTimeout', function (this: unknown) {
      assert.equal(this, globalThis); cleared++;
    });
    const session = createSpotlightSearch(() => {});
    session.update('one'); session.update('two'); session.dispose();
    assert.equal(scheduled, 2);
    assert.equal(cleared, 2);
  } finally { Reflect.set(globalThis, 'setTimeout', originalSet); Reflect.set(globalThis, 'clearTimeout', originalClear); }
});

test('minimal opaque projection keeps order and only proven optional nested fields', () => {
  const category = { id: 'cat', name: 'Arte', slug: 'arte' };
  const result = parseSpotlight({ success: true, data: {
    businesses: [
      { name: ' One ', slug: 'a/b', rank: 123, category_name: 'Invented', modality: 'INVALID' },
      null, {}, { name: 'bad', slug: '..' }, { name: 'bad Unicode', slug: '\uD800' },
      { name: 'Two', slug: 'two', tagline: 'Hola', category, modality: 'HYBRID', logo_image: 'javascript:x' },
    ],
    categories: [null, category, { id: 'bad' }, { ...category, slug: '\uD800' }],
  } });
  assert.equal(result.businesses.length, 2);
  assert.deepEqual(result.businesses[0], { name: 'One', slug: 'a/b', tagline: '', logo_image: null });
  assert.equal(result.businesses[1]?.category?.name, 'Arte');
  assert.equal(result.businesses[1]?.modality, 'HYBRID');
  assert.deepEqual(result.categories, [category]);
  assert.deepEqual(parseSpotlight({ success: true, data: { businesses: [], categories: [] } }), { businesses: [], categories: [] });
});

test('paths encode one segment and unsafe image schemes/credentials are rejected', () => {
  assert.equal(businessSearchHref('a/b?# ñ'), '/emprendimientos/a%2Fb%3F%23%20%C3%B1');
  assert.equal(categorySearchHref('a&b'), '/?category=a%26b');
  assert.throws(() => businessSearchHref('..'));
  for (const value of [null, '', '//host/image', '/image', 'data:image/png;base64,x', 'javascript:alert(1)', 'https://u:p@example.com/x']) {
    assert.equal(safeSpotlightImage(value), null);
  }
  assert.equal(safeSpotlightImage('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeSpotlightImage('http://example.com/a'), 'http://example.com/a');
});

test('recents cap five, trim/dedupe, rerun values and clear persist without storing invalid input', () => {
  const data = new Map<string, string>();
  const storage = () => ({
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
  });
  let recent: string[] = [];
  for (const query of ['one', 'two', 'three', 'four', 'five', 'six', ' TWO ']) recent = rememberSearch(query, recent, storage);
  assert.deepEqual(recent, ['TWO', 'six', 'five', 'four', 'three']);
  assert.deepEqual(readRecent(storage), recent);
  assert.deepEqual(normalizeRecent([null, {}, 'x', ' ', 'x'.repeat(81), 'good']), ['good']);
  clearRecent(storage);
  assert.equal(data.has(RECENT_SEARCHES_KEY), false);
  assert.deepEqual(readRecent(storage), []);
  data.set(RECENT_SEARCHES_KEY, '{bad');
  assert.deepEqual(readRecent(storage), []);
});

test('denied storage never interrupts in-session recent searches', () => {
  const denied = () => { throw new Error('denied'); };
  assert.deepEqual(readRecent(denied), []);
  assert.deepEqual(rememberSearch('hello', [], denied), ['hello']);
  assert.doesNotThrow(() => clearRecent(denied));
});
