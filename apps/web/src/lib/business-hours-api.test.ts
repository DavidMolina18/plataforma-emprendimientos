import test from 'node:test';
import assert from 'node:assert/strict';
import { API_BASE, fetchApprovedBusinesses, fetchBusinessBySlug, fetchMyBusiness, OwnerApiError, updateBusinessHours } from './api';
import { mapBusinessSchema } from './map-businesses';
import { nearbyBusinessSchema, nearbyMapRows } from './nearby-businesses';
import type { OpeningHours } from './business-hours';

const business = {
  id: 'business/id', owner_id: 'owner', name: 'Business', slug: 'business', tagline: 'Tagline',
  story: 'A story', whatsapp: '+573001234567', category_id: 'category', logo_image: null,
  cover_image: null, views_count: 0, status: 'APPROVED', created_at: null, updated_at: null,
};
const spatial = { ...business, modality: 'PHYSICAL', address: null, delivery_zones: [],
  category_name: 'Category', category_slug: 'category', lat: 6, lng: -75 };
const hours = { mon: [{ open: '09:00', close: '17:00' }] };
test('owner/detail/catalog/spatial and nearby conversion preserve valid metadata and legacy omissions', async () => {
  const original = globalThis.fetch;
  try {
    for (const opening_hours of [hours, null, {}, undefined]) {
      for (const is_open_now of [true, false, null, undefined]) {
        const metadata = { ...(opening_hours === undefined ? {} : { opening_hours }),
          ...(is_open_now === undefined ? {} : { is_open_now }) };
        globalThis.fetch = async (url) => Response.json({ success: true,
          data: String(url).endsWith('/businesses') ? [{ ...business, ...metadata }] : { ...business, ...metadata } });
        const rows = [await fetchMyBusiness('token'), await fetchBusinessBySlug('business'), (await fetchApprovedBusinesses())[0],
          mapBusinessSchema.parse({ ...spatial, ...metadata }),
          nearbyMapRows([nearbyBusinessSchema.parse({ ...spatial, ...metadata })])[0]];
        for (const row of rows) {
          assert.deepEqual(row?.opening_hours, opening_hours);
          assert.equal(row?.is_open_now, is_open_now);
        }
      }
    }
  } finally { globalThis.fetch = original; }
});
test('invalid read metadata is unavailable, not fatal to an otherwise valid business', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => Response.json({ success: true, data: { ...business, opening_hours: { mon: 'bad' }, is_open_now: 'true' } });
    assert.equal((await fetchMyBusiness('token'))?.opening_hours, null);
    assert.equal((await fetchBusinessBySlug('business'))?.is_open_now, null);
    assert.equal(mapBusinessSchema.parse({ ...spatial, opening_hours: [] }).opening_hours, null);
    assert.equal(nearbyBusinessSchema.parse({ ...spatial, opening_hours: [] }).opening_hours, null);
  } finally { globalThis.fetch = original; }
});
test('PUT sends only selected ID hours with JSON auth/abort and accepts only validated persisted response', async () => {
  const original = globalThis.fetch;
  let status = 200;
  let data: unknown = { opening_hours: hours };
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init! });
    return Response.json({ success: status === 200, data }, { status });
  };
  try {
    const abort = new AbortController();
    assert.deepEqual(await updateBusinessHours('business/id', hours, 'token', abort.signal), { opening_hours: hours });
    assert.equal(calls[0].url, `${API_BASE}/businesses/business%2Fid/hours`);
    assert.equal(calls[0].init.method, 'PUT');
    assert.equal(calls[0].init.signal, abort.signal);
    assert.equal(calls[0].init.cache, 'no-store');
    assert.equal(calls[0].init.credentials, 'omit');
    assert.deepEqual(calls[0].init.headers, { Accept: 'application/json', Authorization: 'Bearer token', 'Content-Type': 'application/json' });
    assert.deepEqual(JSON.parse(calls[0].init.body as string), { opening_hours: hours });
    for (const value of [null, {}]) {
      data = { opening_hours: value };
      assert.deepEqual(await updateBusinessHours('id', value, 'token'), data);
    }
    for (const code of [400, 401, 403, 404, 409, 500]) {
      status = code;
      await assert.rejects(updateBusinessHours('id', hours, 'token'), (error: unknown) =>
        error instanceof OwnerApiError && error.status === code && !/imagen|galería/.test(error.message));
    }
    status = 200;
    for (const invalid of [{}, { opening_hours: 'bad' }, { opening_hours: { mon: [{ open: '09:00', close: '09:00' }] } }]) {
      data = invalid;
      await assert.rejects(updateBusinessHours('id', hours, 'token'), (error: unknown) => error instanceof OwnerApiError && error.status === 502);
    }
    const before = calls.length;
    await assert.rejects(updateBusinessHours('id', hours, ''));
    await assert.rejects(updateBusinessHours('id', 'bad' as unknown as OpeningHours, 'token'));
    assert.equal(calls.length, before);
    globalThis.fetch = async () => { throw new Error('network'); };
    await assert.rejects(updateBusinessHours('id', hours, 'token'), /network/);
  } finally { globalThis.fetch = original; }
});
