import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchAdminBusinesses, updateBusinessStatus } from '../../lib/api';
import type { AdminBusiness } from '../../types/business';
import { adminAccess, dismissNoticeAfter, displayDate, displayModality, emptyStatusMessage, mergeModeratedBusiness, ModerationSession, RequestRevision, safeImageUrl } from './moderation';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const business: AdminBusiness = {
  id: 'business', name: 'Example', slug: 'example', tagline: 'Example tagline',
  story: 'Full story', whatsapp: '123456789', category_id: 'category',
  logo_image: null, cover_image: null, views_count: null, status: 'PENDING',
  created_at: null, updated_at: null, owner_id: 'owner',
  category: { id: 'category', name: 'Category', slug: 'category' },
  owner: { name: 'Owner', email: 'owner@example.test' },
};

test('admin listing uses explicit status, private token, no-store, and AbortSignal', async () => {
  const controller = new AbortController();
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/businesses\?status=PENDING$/);
    assert.equal(init?.cache, 'no-store');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer isolated-token');
    assert.equal(init?.signal, controller.signal);
    return Response.json({ success: true, data: [business] });
  };
  assert.deepEqual(await fetchAdminBusinesses('PENDING', 'isolated-token', controller.signal), [
    { ...business, modality: 'PHYSICAL', delivery_zones: [] },
  ]);
});

test('PATCH sends only the decision and preserves joins when reconciling the returned row', async () => {
  const { owner: _owner, category: _category, ...row } = business;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/businesses\/business\/status$/);
    assert.equal(init?.method, 'PATCH');
    assert.equal(init?.body, JSON.stringify({ status: 'APPROVED' }));
    assert.equal(init?.cache, 'no-store');
    return Response.json({ success: true, data: { ...row, status: 'APPROVED' } });
  };
  const updated = mergeModeratedBusiness(business, await updateBusinessStatus('business', 'APPROVED', 'token'));
  assert.equal(updated.status, 'APPROVED');
  assert.deepEqual(updated.owner, business.owner);
  assert.deepEqual(updated.category, business.category);
});

test('helpers reject API error envelopes, malformed data, and missing tokens', async () => {
  globalThis.fetch = async () => Response.json({ success: false, error: 'Access denied' }, { status: 403 });
  await assert.rejects(fetchAdminBusinesses('APPROVED', 'token'), /Access denied/);
  globalThis.fetch = async () => Response.json({ success: false, error: 'Decision failed' });
  await assert.rejects(updateBusinessStatus('business', 'REJECTED', 'token'), /Decision failed/);
  globalThis.fetch = async () => Response.json({ success: true, data: [{ id: 'incomplete' }] });
  await assert.rejects(fetchAdminBusinesses('PENDING', 'token'), /datos de moderación no válidos/);
  globalThis.fetch = async () => { throw new Error('must not fetch without token'); };
  await assert.rejects(fetchAdminBusinesses('PENDING', ''), /sesión/);
});

test('abort is propagated instead of being swallowed as an empty successful list', async () => {
  globalThis.fetch = async (_url, init) => {
    assert.equal(init?.signal?.aborted, true);
    throw new DOMException('Aborted', 'AbortError');
  };
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fetchAdminBusinesses('PENDING', 'token', controller.signal), { name: 'AbortError' });
});

test('unknown modality, invalid dates, and unsafe links do not fabricate metadata', () => {
  assert.equal(displayModality(null), 'Modalidad no especificada');
  assert.equal(displayModality('   '), 'Modalidad no especificada');
  assert.match(displayModality('Atención DIGITAL'), /^Digital \(según la dirección\)$/);
  assert.match(displayModality('Street 123'), /^Presencial \(según la dirección\)$/);
  assert.equal(displayDate(null), 'Fecha no disponible');
  assert.equal(displayDate('invalid'), 'Fecha no disponible');
  assert.equal(safeImageUrl('javascript:alert(1)'), undefined);
  assert.equal(safeImageUrl('data:text/html,x'), undefined);
  assert.equal(safeImageUrl('https://example.test/image.png'), 'https://example.test/image.png');
});

test('invalidated reads cannot publish after tab, mutation, or auth cleanup', async () => {
  const revision = new RequestRevision();
  const oldRead = revision.invalidate();
  const publish = Promise.resolve().then(() => revision.isCurrent(oldRead));
  const newRead = revision.invalidate();
  assert.equal(await publish, false);
  assert.equal(revision.isCurrent(newRead), true);
  revision.invalidate();
  assert.equal(revision.isCurrent(newRead), false);
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
const rows = ['a', 'b', 'c'].map((id) => ({ ...business, id, name: id }));
const ids = (session: ModerationSession) => session.getSnapshot().rows?.map((row) => row.id);

test('used lifecycle removes before PATCH invocation/settlement and announces success only after success', async () => {
  const patch = deferred<AdminBusiness>();
  const session: ModerationSession = new ModerationSession('token', {
    list: async () => rows,
    update: async () => {
      assert.deepEqual(ids(session), ['a', 'c']);
      assert.equal(session.getSnapshot().notice, '');
      return patch.promise;
    },
  });
  session.start();
  await tick();
  const work = session.decide(rows[1], 'APPROVED');
  assert.deepEqual(ids(session), ['a', 'c']);
  assert.equal(session.getSnapshot().pending.has('b'), true);
  assert.equal(session.getSnapshot().notice, '');
  patch.resolve({ ...rows[1], status: 'APPROVED' });
  assert.equal(await work, true);
  assert.deepEqual(ids(session), ['a', 'c']);
  assert.match(session.getSnapshot().notice, /aprobado correctamente/);
  session.clearNotice();
  assert.equal(session.getSnapshot().notice, '');
  session.dispose();
});

test('concurrent failures restore original order without restoring a concurrent success; duplicates locked', async () => {
  const patches = new Map(rows.map((row) => [row.id, deferred<AdminBusiness>()]));
  let calls = 0;
  const session = new ModerationSession('token', {
    list: async () => rows,
    update: (id) => { calls++; return patches.get(id)!.promise; },
  });
  session.start();
  await tick();
  const a = session.decide(rows[0], 'APPROVED');
  const b = session.decide(rows[1], 'REJECTED');
  const c = session.decide(rows[2], 'APPROVED');
  assert.equal(await session.decide(rows[1], 'APPROVED'), false);
  assert.equal(calls, 3);
  assert.deepEqual(ids(session), []);
  patches.get('b')!.reject(new Error('Save failed'));
  await b;
  assert.deepEqual(ids(session), ['b']);
  assert.equal(session.getSnapshot().notice, '');
  assert.match(session.getSnapshot().mutationError, /b.*Save failed/);
  patches.get('c')!.resolve({ ...rows[2], status: 'APPROVED' });
  await c;
  patches.get('a')!.reject(new Error('Offline'));
  await a;
  assert.deepEqual(ids(session), ['a', 'b']);
  assert.equal(session.getSnapshot().pending.size, 0);
  // A retry uses the restored row, not a stale lock.
  assert.equal(await session.decide(rows[1], 'REJECTED'), false);
  assert.equal(calls, 4);
  session.dispose();
});

test('stale refresh ignored after optimistic start even if transport ignores abort', async () => {
  const refresh = deferred<AdminBusiness[]>();
  const patch = deferred<AdminBusiness>();
  let reads = 0;
  const session = new ModerationSession('token', {
    list: () => ++reads === 1 ? Promise.resolve(rows) : refresh.promise,
    update: () => patch.promise,
  });
  session.start();
  await tick();
  const read = session.reload();
  const work = session.decide(rows[0], 'REJECTED');
  refresh.resolve(rows);
  await read;
  assert.deepEqual(ids(session), ['b', 'c']);
  patch.reject(new Error('Offline'));
  await work;
  assert.deepEqual(ids(session), ['a', 'b', 'c']);
  assert.equal(reads, 2);
  session.dispose();
});

test('tab changes defer reads while locked and failure never inserts into the destination status', async () => {
  const patch = deferred<AdminBusiness>();
  const statuses: string[] = [];
  const approved = { ...business, id: 'approved', status: 'APPROVED' as const };
  const session = new ModerationSession('token', {
    list: async (status) => { statuses.push(status); return status === 'APPROVED' ? [approved] : rows; },
    update: () => patch.promise,
  });
  session.start();
  await tick();
  const work = session.decide(rows[0], 'APPROVED');
  session.selectStatus('APPROVED');
  assert.equal(session.getSnapshot().rows, null);
  assert.deepEqual(statuses, ['PENDING']);
  patch.reject(new Error('Denied'));
  await work;
  await tick();
  assert.deepEqual(ids(session), ['approved']);
  assert.equal(session.getSnapshot().notice, '');
  assert.match(session.getSnapshot().mutationError, /Denied/);
  session.selectStatus('PENDING');
  await tick();
  assert.deepEqual(ids(session), ['a', 'b', 'c']);
  session.dispose();
});

test('tab read revisions and disposal reject late reads and mutations across effect restart', async () => {
  const stale = deferred<AdminBusiness[]>();
  const patch = deferred<AdminBusiness>();
  let signal: AbortSignal | undefined;
  let reads = 0;
  const session = new ModerationSession('token', {
    list: async () => ++reads === 2 ? stale.promise : rows,
    update: (_id, _decision, _token, value) => { signal = value; return patch.promise; },
  });
  session.start();
  await tick();
  session.selectStatus('APPROVED');
  session.selectStatus('PENDING');
  await tick();
  stale.resolve([{ ...business, status: 'APPROVED' }]);
  await tick();
  assert.deepEqual(ids(session), ['a', 'b', 'c']);
  const work = session.decide(rows[0], 'APPROVED');
  session.dispose();
  assert.equal(signal?.aborted, true);
  assert.equal(session.getSnapshot().rows, null);
  session.start();
  await tick();
  patch.resolve({ ...rows[0], status: 'APPROVED' });
  assert.equal(await work, false);
  assert.deepEqual(ids(session), ['a', 'b', 'c']);
  assert.equal(session.getSnapshot().notice, '');
  session.dispose();
});

test('failed reads remain errors, not empty success, and can be retried', async () => {
  let fail = true;
  const session = new ModerationSession('token', {
    list: async () => { if (fail) throw new Error('Read failed'); return []; },
    update: async () => { throw new Error('unused'); },
  });
  session.start();
  await tick();
  assert.equal(session.getSnapshot().rows, null);
  assert.equal(session.getSnapshot().error, 'Read failed');
  fail = false;
  await session.reload();
  assert.deepEqual(ids(session), []);
  assert.equal(session.getSnapshot().error, '');
  assert.equal(session.getSnapshot().loading, false);
  session.dispose();
});

test('admin guard waits for loading and denies every missing credential/non-admin combination', () => {
  for (const authenticated of [false, true]) {
    for (const role of [undefined, 'USER', 'ADMIN']) {
      for (const token of [null, '', 'token']) {
        assert.equal(adminAccess(true, authenticated, role, token), 'loading');
        assert.equal(adminAccess(false, authenticated, role, token), authenticated && role === 'ADMIN' && token ? 'allowed' : 'denied');
      }
    }
  }
});

test('tab empty copy uses the exact pending requirement and status-specific alternatives', () => {
  assert.equal(emptyStatusMessage('PENDING'), 'No hay emprendimientos pendientes por moderar');
  assert.match(emptyStatusMessage('APPROVED'), /Aprobados/);
  assert.match(emptyStatusMessage('REJECTED'), /Rechazados/);
});

test('notice expiration is temporary and cleanup cancels old-session/changed-notice timers', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  let dismissed = 0;
  const cancel = dismissNoticeAfter(() => dismissed++);
  context.mock.timers.tick(4999);
  assert.equal(dismissed, 0);
  context.mock.timers.tick(1);
  assert.equal(dismissed, 1);
  cancel();
  const dispose = dismissNoticeAfter(() => dismissed++);
  dispose();
  context.mock.timers.tick(5000);
  assert.equal(dismissed, 1);
});
