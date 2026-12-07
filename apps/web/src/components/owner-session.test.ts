import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Business, BusinessAnalytics, BusinessGalleryImage } from '../types/business';
import type { BusinessTelemetry } from '../lib/business-telemetry';
import { OwnerApiError } from '../lib/api';
import { createPeriodController } from './business-telemetry';
import { createOwnerGallerySession } from './owner-gallery';
import { createOwnerDropsController } from './owner-drops';
import { selectOwnerSession, type OwnedSession } from './owner-session';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
}
const analytics: BusinessAnalytics = { views_count: 12, total_whatsapp_clicks: 3, gallery: [] };
const image: BusinessGalleryImage = { id: 'image', image_url: 'https://example.test/image.png', caption: null, display_order: 0 };
const report: BusinessTelemetry = { days: 30, summary: { totalViews: 12, totalQrScans: 0,
  totalWhatsappClicks: 3, totalDirectionsClicks: 0, conversionRate: 25 }, series: [] };

test('dashboard siblings use unique exact business-only keys; all widgets own identity-sensitive effects', () => {
  const source = (path: string) => readFileSync(join(process.cwd(), '../web/src', path), 'utf8');
  const dashboard = source('app/dashboard/page.tsx');
  const keys = ['analytics', 'insights', 'drops'].map((prefix) => `key={\`${prefix}-\${business.id}\`}`);
  for (const key of keys) assert.equal(dashboard.split(key).length - 1, 1);
  assert.equal(new Set(keys).size, 3);
  for (const path of ['app/dashboard/page.tsx', 'components/BusinessAnalyticsPanel.tsx',
    'components/BusinessInsights.tsx', 'components/OwnerDrops.tsx']) {
    assert.doesNotMatch(source(path), /key=\{[^}\n]*token/);
  }
  for (const [file, identity, effect] of [
    ['BusinessAnalyticsPanel', 'businessId, token', 'controller'],
    ['BusinessInsights', 'business.id, token', 'session'],
    ['OwnerDrops', 'business.id, token', 'controller'],
  ]) {
    const widget = source(`components/${file}.tsx`);
    assert.ok(widget.includes(`useOwnerSession(${identity}, () =>`));
    assert.ok(widget.includes(`[${effect}]`));
    assert.doesNotMatch(widget, /const \[(?:session|controller)\] = useState/);
  }
  assert.ok(source('app/dashboard/page.tsx').includes('businessToken !== token'));
});

test('owner selection is render-pure, stable for same identity, and replaces credentials/business/scope without a key', () => {
  let constructions = 0;
  const create = () => ({ sequence: ++constructions });
  const first = selectOwnerSession(null, 'one', 'old', create, true);
  assert.equal(constructions, 1);
  assert.equal(selectOwnerSession(first, 'one', 'old', create, true), first);
  const rotated = selectOwnerSession(first, 'one', 'new', create, true);
  const switched = selectOwnerSession(rotated, 'two', 'new', create, true);
  const status = selectOwnerSession(switched, 'two', 'new', create, false);
  assert.equal(constructions, 4);
  assert.notEqual(rotated.session, first.session);
  assert.notEqual(switched.session, rotated.session);
  assert.notEqual(status.session, switched.session);
});

test('period owner selection reloads token/business credentials and isolates late old completions without keys', async () => {
  const requests: { id: string; token: string; signal?: AbortSignal; task: ReturnType<typeof deferred<BusinessTelemetry>> }[] = [];
  let owner: OwnedSession<ReturnType<typeof createPeriodController>> | null = null;
  const select = (id: string, token: string) => selectOwnerSession(owner, id, token, () => createPeriodController({
    businessId: id, token, allowed: () => true,
    read: (_id, _days, _token, signal) => {
      const task = deferred<BusinessTelemetry>();
      requests.push({ id: _id, token: _token, signal, task }); return task.promise;
    },
  }));
  owner = select('one', 'old');
  const old = owner.session;
  const first = old.start();
  owner = select('one', 'rotated');
  old.dispose();
  assert.equal(requests[0].signal?.aborted, true);
  const rotated = owner.session;
  assert.equal(rotated.getSnapshot().data, null);
  const second = rotated.start();
  requests[1].task.resolve(report); await second;
  requests[0].task.resolve({ ...report, summary: { ...report.summary, totalViews: 999 } }); await first;
  assert.equal(rotated.getSnapshot().data?.summary.totalViews, 12);
  owner = select('two', 'rotated');
  rotated.dispose();
  assert.equal(owner.session.getSnapshot().data, null);
  const third = owner.session.start();
  assert.deepEqual(requests.map(({ id, token }) => [id, token]), [['one', 'old'], ['one', 'rotated'], ['two', 'rotated']]);
  requests[2].task.resolve(report); await third;
  owner.session.dispose();
});

test('gallery rotation rebuilds every API callback, clears old data, and rejects late old writes', async () => {
  const calls: string[][] = [];
  let activeBusiness = 'one';
  const oldUpload = deferred<BusinessGalleryImage>();
  let oldSignal: AbortSignal | undefined;
  const api = {
    fetchMyBusiness: async (token: string) => { calls.push(['owns', token]); return { id: activeBusiness } as Business; },
    fetchBusinessAnalytics: async (token: string) => { calls.push(['read', token]); return analytics; },
    uploadGalleryImage: async (id: string, _file: File, _caption: string, token: string, signal?: AbortSignal) => {
      calls.push(['upload', id, token]);
      if (token === 'old') { oldSignal = signal; return oldUpload.promise; }
      return image;
    },
    deleteGalleryImage: async (id: string, imageId: string, token: string) => {
      calls.push(['remove', id, token]);
      throw new OwnerApiError(404, imageId);
    },
  };
  let owner = selectOwnerSession(null, 'one', 'old', () => createOwnerGallerySession('one', 'old', api));
  await owner.session.start();
  const old = owner.session;
  const write = old.upload(new File(['x'], 'x.png', { type: 'image/png' }), '');
  owner = selectOwnerSession(owner, 'one', 'new', () => createOwnerGallerySession('one', 'new', api));
  old.dispose();
  assert.equal(oldSignal?.aborted, true);
  assert.equal(owner.session.getSnapshot().data, null);
  await owner.session.start();
  oldUpload.resolve(image);
  assert.equal(await write, false);
  assert.deepEqual(owner.session.getSnapshot().data?.gallery, []);
  await owner.session.upload(new File(['x'], 'x.png', { type: 'image/png' }), '');
  await owner.session.remove(image); // First 404 retains the retry identity.
  await owner.session.remove(image); // Retry verifies ownership with the new token.
  assert.ok(calls.filter(([kind, token]) => kind === 'owns' && token === 'new').length >= 4);
  assert.ok(calls.some((call) => call.join() === 'upload,one,new'));
  assert.ok(calls.some((call) => call.join() === 'remove,one,new'));
  const previous = owner.session;
  activeBusiness = 'two';
  owner = selectOwnerSession(owner, 'two', 'new', () => createOwnerGallerySession('two', 'new', api));
  previous.dispose();
  assert.equal(owner.session.getSnapshot().data, null);
  await owner.session.start();
  await owner.session.upload(new File(['x'], 'x.png', { type: 'image/png' }), '');
  assert.ok(calls.some((call) => call.join() === 'upload,two,new'));
  owner.session.dispose();
});

test('gallery cancelled ownership check cannot launch a follow-up analytics read under old credentials', async () => {
  const owned = deferred<Business | null>();
  let reads = 0;
  const session = createOwnerGallerySession('one', 'old', {
    fetchMyBusiness: () => owned.promise,
    fetchBusinessAnalytics: async () => { reads++; return analytics; },
    uploadGalleryImage: async () => image, deleteGalleryImage: async () => ({ id: image.id }),
  });
  const pending = session.start();
  session.dispose();
  owned.resolve({ id: 'one' } as Business);
  await pending;
  assert.equal(reads, 0);
  assert.equal(session.getSnapshot().data, null);
});

test('drops rebuilds on token/business/approval changes; StrictMode replay and old writes cannot leak', async () => {
  const calls: string[][] = [];
  const pending = deferred<typeof drop>();
  const drop = { id: 'drop', business_id: 'one', title: 'New drop', description: null,
    expires_at: '2099-01-01T00:00:00Z', created_at: '2026-12-06T00:00:00Z' };
  let changed = 0;
  const create = (id: string, token: string, approved: boolean) => createOwnerDropsController(id, token, approved, () => {}, {
    fetch: async (id) => { calls.push(['read', id]); return null; },
    create: async (id, token) => { calls.push(['create', id, token]); return token === 'old' ? pending.promise : { ...drop, business_id: id }; },
    end: async (id, _dropId, token) => { calls.push(['end', id, token]); },
  }, () => { changed++; });
  let owner = selectOwnerSession(null, 'one', 'old', () => create('one', 'old', true), true);
  await owner.session.start();
  const old = owner.session;
  const write = old.create({ title: 'Old drop', durationHours: 24 });
  old.dispose();
  await old.start(); // Effect setup → cleanup → setup, not a permanently disposed controller.
  assert.equal(old.getSnapshot().busy, false);
  owner = selectOwnerSession(owner, 'one', 'new', () => create('one', 'new', true), true);
  old.dispose();
  assert.equal(owner.session.getSnapshot().drop, null);
  assert.equal(owner.session.getSnapshot().known, false);
  await owner.session.start();
  await owner.session.create({ title: 'New drop', durationHours: 48 });
  pending.resolve(drop); await write;
  assert.equal(changed, 1);
  assert.equal(owner.session.getSnapshot().busy, false);
  const previous = owner.session;
  owner = selectOwnerSession(owner, 'two', 'new', () => create('two', 'new', false), false);
  previous.dispose();
  await owner.session.start();
  assert.equal(owner.session.getSnapshot().known, false);
  assert.equal(owner.session.getSnapshot().drop, null);
  await owner.session.create({ title: 'New drop', durationHours: 24 });
  await owner.session.end();
  assert.ok(calls.some((call) => call.join() === 'create,one,new'));
  assert.ok(calls.some((call) => call.join() === 'create,two,new'));
  assert.ok(calls.some((call) => call.join() === 'end,two,new'));
  assert.ok(!calls.some((call) => call.join() === 'read,two'));
  owner.session.dispose();
});

test('drops external snapshot subscribers see fresh setup, never a disposed ignored-abort read', async () => {
  const late = deferred<null>();
  let signal: AbortSignal | undefined;
  const controller = createOwnerDropsController('one', 'old', true, () => {}, {
    fetch: (_id, value) => { signal = value; return late.promise; },
    create: async () => { throw new Error('unused'); }, end: async () => {},
  });
  const initial = controller.getSnapshot();
  assert.equal(initial.loading, true);
  assert.equal(controller.getSnapshot(), initial);
  let notifications = 0;
  const unsubscribe = controller.subscribe(() => { notifications++; });
  const pending = controller.start();
  assert.ok(notifications > 0);
  controller.dispose();
  assert.equal(signal?.aborted, true);
  const disposed = controller.getSnapshot();
  const count = notifications;
  late.resolve(null); await pending;
  assert.equal(notifications, count);
  assert.equal(controller.getSnapshot(), disposed);
  unsubscribe();
  await controller.start();
  assert.equal(notifications, count);
  assert.equal(controller.getSnapshot().known, true);
  controller.dispose();
});
