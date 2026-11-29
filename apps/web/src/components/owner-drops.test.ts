import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOwnerDrop, createOwnerDropsController, dropInputSchema, endOwnerDrop, fetchOwnerDrop, selectOwnerDrop, type OwnerDropsState } from './owner-drops';

const row = { id: 'd', business_id: 'b', title: 'Oferta especial', description: null,
  expires_at: '2099-01-02T00:00:00Z', created_at: '2026-11-29T10:00:00Z' };
test('owner validation trims title and restricts durations/lengths', () => {
  assert.equal(dropInputSchema.parse({ title: '  Hola  ', durationHours: 24 }).title, 'Hola');
  for (const input of [{ title: 'abc', durationHours: 24 }, { title: 'a'.repeat(91), durationHours: 24 },
    { title: 'Valid', description: 'a'.repeat(241), durationHours: 48 }, { title: 'Valid', durationHours: 12 }]) {
    assert.equal(dropInputSchema.safeParse(input).success, false);
  }
});
test('feed chooses exact business and deterministic latest duplicate', () => {
  assert.equal(selectOwnerDrop([{ ...row, business_id: 'other' }, row, { ...row, id: 'z' }], 'b')?.id, 'z');
});
test('feed no-store and owner POST/DELETE use explicit IDs, Bearer and mutation response', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const send = (async (url, init) => {
    calls.push({ url: String(url), init: init! });
    return new Response(JSON.stringify({ success: true, data: String(url).endsWith('/drops') && init?.method !== 'POST' ? [row] : init?.method === 'DELETE' ? { id: row.id } : row }));
  }) as typeof fetch;
  const signal = new AbortController().signal;
  assert.equal((await fetchOwnerDrop('b', signal, send))?.id, 'd');
  assert.equal((await createOwnerDrop('b', 'token', { title: ' Hello ', durationHours: 24 }, signal, send)).id, 'd');
  await endOwnerDrop('b', 'd', 'token', signal, send);
  assert.equal(calls[0].init.cache, 'no-store');
  assert.equal(calls[1].init.headers && new Headers(calls[1].init.headers).get('Authorization'), 'Bearer token');
  assert.equal(JSON.parse(calls[1].init.body as string).title, 'Hello');
  assert.ok(calls[2].url.endsWith('/businesses/b/drops/d'));
});
test('mutation failures and mismatched business responses reject', async () => {
  const signal = new AbortController().signal;
  await assert.rejects(createOwnerDrop('b', 'token', { title: 'Hello', durationHours: 24 }, signal,
    (async () => new Response('{}', { status: 401 })) as typeof fetch), /sesión/);
  await assert.rejects(createOwnerDrop('other', 'token', { title: 'Hello', durationHours: 24 }, signal,
    (async () => new Response(JSON.stringify({ success: true, data: row }))) as typeof fetch), /corresponde/);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
test('owner mutation supersedes ignored-abort feed; approved refresh reconciles after immediate mutation state', async () => {
  const old = deferred<typeof row | null>();
  const fresh = deferred<typeof row | null>();
  let fetches = 0;
  let changed = 0;
  const states: OwnerDropsState[] = [];
  const controller = createOwnerDropsController('b', 'session', true, (state) => states.push(state), {
    fetch: () => (++fetches === 1 ? old.promise : fresh.promise),
    create: async () => row, end: async () => {},
  }, () => changed++);
  const read = controller.refresh();
  await controller.create({ title: 'New title', durationHours: 24 });
  assert.equal(states.at(-1)?.drop?.id, 'd');
  assert.equal(changed, 1);
  old.resolve(null);
  await read;
  assert.equal(states.at(-1)?.drop?.id, 'd');
  fresh.resolve({ ...row, title: 'Fresh title' });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(states.at(-1)?.drop?.title, 'Fresh title');
  controller.dispose();
});
test('business/session disposal prevents late reads or mutations from publishing or notifying', async () => {
  const mutation = deferred<typeof row>();
  const states: OwnerDropsState[] = [];
  let changed = 0;
  let signal: AbortSignal | undefined;
  const controller = createOwnerDropsController('old-business', 'old-session', false, (state) => states.push(state), {
    fetch: async () => null,
    create: async (_id, _token, _input, value) => { signal = value; return mutation.promise; },
    end: async () => {},
  }, () => changed++);
  const pending = controller.create({ title: 'Hello', durationHours: 48 });
  controller.dispose();
  assert.equal(signal?.aborted, true);
  const before = states.length;
  mutation.resolve(row);
  await pending;
  assert.equal(states.length, before);
  assert.equal(changed, 0);
});
test('non-approved state stays unknown until mutation and is not erased by an absent public feed', async () => {
  const states: OwnerDropsState[] = [];
  let reads = 0;
  const controller = createOwnerDropsController('b', 'token', false, (state) => states.push(state), {
    fetch: async () => { reads++; return null; }, create: async () => row, end: async () => {},
  });
  await controller.refresh();
  assert.equal(reads, 0);
  await controller.create({ title: 'Hello', durationHours: 24 });
  await controller.refresh();
  assert.equal(reads, 0);
  assert.equal(states.at(-1)?.drop?.id, 'd');
  assert.equal(states.at(-1)?.known, true);
  await controller.end();
  assert.equal(states.at(-1)?.drop, null);
  controller.dispose();
});
test('mutation errors release busy state, retain known data and allow retry', async () => {
  const states: OwnerDropsState[] = [];
  let calls = 0;
  const controller = createOwnerDropsController('b', 'token', false, (state) => states.push(state), {
    fetch: async () => null,
    create: async () => { if (++calls === 1) throw new Error('Try again'); return row; }, end: async () => {},
  });
  await controller.create({ title: 'Hello', durationHours: 24 });
  assert.equal(states.at(-1)?.busy, false);
  assert.equal(states.at(-1)?.error, 'Try again');
  await controller.create({ title: 'Hello', durationHours: 24 });
  assert.equal(states.at(-1)?.drop?.id, 'd');
  assert.equal(states.at(-1)?.error, null);
  controller.dispose();
});
