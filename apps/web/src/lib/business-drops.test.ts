import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { activeDrop, dropExpiry, dropMetadataShape, dropRows, remainingDropTime, watchDropClock } from './business-drops';
import { nearbyBusinessSchema, nearbyMapRows } from './nearby-businesses';
import { mapBusinessSchema } from './map-businesses';
import { catalogDiscoveryRows, emptyNearbyState } from '../components/nearby-discovery';
import { onlineBusinesses } from '../components/map-explorer';
import type { Business } from '../types/business';

const expires_at = '2026-12-01T10:00:00-03:00';
const end = Date.parse(expires_at);
const metadata = { has_active_drop: true, active_drop_title: 'Oferta especial', active_drop_expires_at: expires_at };
test('legacy omissions, nulls and flags alone do not activate drops', () => {
  for (const row of [{}, { has_active_drop: true }, { active_drop: null }, { ...metadata, has_active_drop: false }]) {
    assert.equal(activeDrop(row, end - 1), null);
  }
  assert.deepEqual(z.object(dropMetadataShape).parse({}), {});
  assert.equal(activeDrop(metadata, null), null);
});
test('nested and flat data preserve offsets and strict expiry', () => {
  assert.equal(activeDrop(metadata, end - 1)?.expires_at, expires_at);
  assert.equal(activeDrop(metadata, end), null);
  assert.equal(activeDrop({ active_drop: { id: 'd', title: 'Oferta', expires_at } }, end - 1)?.id, 'd');
  for (const value of ['yesterday', '2026-12-01', '2026-12-01T10:00:00', '2026-02-30T10:00:00Z', '', null]) assert.equal(dropExpiry(value), null);
  assert.equal(remainingDropTime(expires_at, end - 18 * 3600000), '18h 0m');
  assert.deepEqual(dropRows([metadata, {}], true, end - 1), [metadata]);
});
test('spatial validation and nearby conversion preserve drop metadata and ordering', () => {
  const raw = { id: 'b', name: 'Biz', slug: 'biz', tagline: '', logo_image: null, cover_image: null,
    category_id: 'cat', category_name: 'Category', category_slug: 'category', modality: 'PHYSICAL',
    lat: 1, lng: 2, address: null, delivery_zones: [], ...metadata };
  assert.equal(mapBusinessSchema.parse(raw).active_drop_expires_at, expires_at);
  const nearby = nearbyBusinessSchema.parse(raw);
  assert.equal(nearbyMapRows([nearby])[0].active_drop_title, metadata.active_drop_title);
});
test('drop filtering preserves nearby server membership/order without local search, with online parity', () => {
  const business = { id: 'b', name: 'Business', modality: 'ONLINE', status: 'APPROVED', ...metadata } as Business;
  const online = onlineBusinesses([business], { categoryId: null, search: '' });
  assert.equal(dropRows(online, true, end - 1).length, 1);
  assert.equal(dropRows(online, true, end).length, 0);
  const raw = { id: 'near', name: 'Server result', slug: 'near', category_id: 'cat',
    category_name: 'Category', category_slug: 'category', modality: 'PHYSICAL',
    lat: 1, lng: 2, address: null, delivery_zones: [], ...metadata };
  const first = nearbyBusinessSchema.parse({ ...raw, id: 'first', distance_meters: 10 });
  const second = nearbyBusinessSchema.parse({ ...raw, id: 'second', distance_meters: 50 });
  const nearby = { ...emptyNearbyState(), userLocation: { lat: 1, lng: 2 }, rows: [first, second] };
  assert.deepEqual(dropRows(catalogDiscoveryRows([], { categoryId: 'unrelated', search: 'not matching' }, nearby), true, end - 1)
    .map((row) => row.id), ['first', 'second']);
});
test('clock schedules exact expiry, restores background time and disposes listeners/timers', () => {
  let now = end - 10;
  let callback = () => {};
  let delay = 0;
  const events = new Map<string, EventListenerOrEventListenerObject>();
  const seen: number[] = [];
  const host = {
    setTimeout(fn: TimerHandler, ms?: number) { callback = fn as () => void; delay = ms!; return 1; },
    clearTimeout() { callback = () => {}; },
    addEventListener(name: string, fn: EventListenerOrEventListenerObject) { events.set(name, fn); },
    removeEventListener(name: string) { events.delete(name); },
  } as unknown as Window;
  const stop = watchDropClock([metadata], (time) => seen.push(time), host, host, () => now);
  assert.equal(delay, 10);
  now = end + 100;
  (events.get('pageshow') as () => void)();
  assert.equal(seen.at(-1), now);
  // The shared hours/drop clock wakes on the next wall-clock minute, not 60s after restoration.
  assert.equal(delay, 59900);
  stop();
  assert.equal(events.size, 0);
  callback();
  assert.equal(seen.length, 2);
});
