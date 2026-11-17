import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { API_BASE, createBusiness, fetchMyBusiness, OwnerApiError, updateBusinessLocation, updateMyBusiness } from '../lib/api';
import type { Business } from '../types/business';
import { createLocationSaveScope, locationDraft, locationPayload, storedSpatialPayload } from './business-location';
import { BusinessLocationFields } from './BusinessLocationFields';

const stored = {
  id: 'business/id', owner_id: 'owner', name: 'Business', slug: 'business', tagline: 'Tagline',
  story: 'A business story', whatsapp: '+573001234567', category_id: 'category', logo_image: null,
  cover_image: null, views_count: 0, status: 'PENDING' as const, created_at: null, updated_at: null,
  modality: 'HYBRID' as const, latitude: 0, longitude: 0, address: 'Stored address', delivery_zones: [],
};

test('three creation payloads preserve exact modes and clear hidden physical/zone state coherently', async () => {
  const original = globalThis.fetch;
  let submitted: any;
  globalThis.fetch = async (_url, init) => {
    submitted = JSON.parse(init!.body as string);
    return Response.json({ success: true, data: { ...stored, modality: submitted.modality } });
  };
  try {
    for (const modality of ['PHYSICAL', 'HYBRID', 'ONLINE'] as const) {
      const payload = locationPayload({ modality, location: { latitude: 0, longitude: 0, address: ' Address ' }, zones: [' Custom ', '', 'Custom', 'Bello'] });
      const result = await createBusiness({ name: 'Business', story: stored.story, whatsapp: stored.whatsapp, categoryId: 'category', ...payload }, 'token');
      assert.equal(result.success, true);
      assert.equal(result.data?.modality, modality);
      assert.equal(submitted.modality, modality);
      assert.equal(submitted.latitude, modality === 'ONLINE' ? null : 0);
      assert.equal(submitted.longitude, modality === 'ONLINE' ? null : 0);
      assert.equal(submitted.address, modality === 'ONLINE' ? null : 'Address');
      assert.deepEqual(submitted.deliveryZones, modality === 'PHYSICAL' ? [] : ['Custom', 'Bello']);
    }
  } finally { globalThis.fetch = original; }
});

test('owner read parser preserves stored mode/zones/zero/null, defaults only missing legacy fields and rejects invalid explicit values', async () => {
  const original = globalThis.fetch;
  let data: any = { ...stored, delivery_zones: ['Unknown custom zone'] };
  globalThis.fetch = async () => Response.json({ success: true, data });
  try {
    const business = await fetchMyBusiness('token');
    assert.equal(business?.modality, 'HYBRID');
    assert.equal(business?.latitude, 0);
    assert.equal(business?.longitude, 0);
    assert.deepEqual(business?.delivery_zones, ['Unknown custom zone']);
    data = { ...stored, delivery_zones: [] };
    assert.equal((await fetchMyBusiness('token'))?.modality, 'HYBRID');
    data = { ...stored, latitude: null, longitude: null };
    delete data.modality; delete data.delivery_zones;
    const legacy = await fetchMyBusiness('token');
    assert.equal(legacy?.modality, 'PHYSICAL');
    assert.deepEqual(legacy?.delivery_zones, []);
    assert.equal(legacy?.latitude, null);
    for (const invalid of [null, 'DIGITAL', '', 0]) {
      data = { ...stored, modality: invalid };
      await assert.rejects(fetchMyBusiness('token'), (error) => error instanceof OwnerApiError && error.status === 502);
    }
    for (const invalid of [null, 'Bello', [2]]) {
      data = { ...stored, delivery_zones: invalid };
      await assert.rejects(fetchMyBusiness('token'), /datos no válidos/);
    }
  } finally { globalThis.fetch = original; }
});

test('selected-ID PATCH uses JSON/auth/no-store/abort and returns parsed stored state; failures never become success', async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  let status = 200;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init! });
    return Response.json({ success: status < 400, data: stored, error: 'internal details' }, { status });
  };
  try {
    const controller = new AbortController();
    const payload = locationPayload(locationDraft(stored));
    const result = await updateBusinessLocation(stored.id, payload, 'token', controller.signal);
    assert.equal(result.modality, 'HYBRID');
    assert.deepEqual(result.delivery_zones, []);
    assert.equal(calls[0].url, `${API_BASE}/businesses/business%2Fid`);
    assert.equal(calls[0].init.method, 'PATCH');
    assert.equal(calls[0].init.cache, 'no-store');
    assert.equal(calls[0].init.credentials, 'omit');
    assert.equal(calls[0].init.signal, controller.signal);
    assert.deepEqual(calls[0].init.headers, { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer token' });
    assert.deepEqual(JSON.parse(calls[0].init.body as string), payload);
    for (const code of [400, 401, 404, 500]) {
      status = code;
      await assert.rejects(updateBusinessLocation(stored.id, payload, 'token'), (error) => error instanceof OwnerApiError && error.status === code && !error.message.includes('internal details'));
    }
    const count = calls.length;
    await assert.rejects(updateBusinessLocation(stored.id, payload, ''), /sesión/);
    assert.equal(calls.length, count);
    globalThis.fetch = async () => { throw new Error('Mock transport failure'); };
    await assert.rejects(updateBusinessLocation(stored.id, payload, 'token'), /Mock transport failure/);
  } finally { globalThis.fetch = original; }
});

test('general edit carries the complete stored spatial snapshot on unrelated /me PATCH', async () => {
  const original = globalThis.fetch;
  let submitted: any;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /businesses\/me$/);
    submitted = JSON.parse(init!.body as string);
    return Response.json({ success: true, data: { ...stored, name: 'Changed' } });
  };
  try {
    const business = { ...stored, delivery_zones: ['Unknown'] };
    const result = await updateMyBusiness({ ...storedSpatialPayload(business), name: 'Changed' }, 'token');
    assert.equal(result.success, true);
    assert.equal(result.data?.modality, 'HYBRID');
    assert.deepEqual(submitted, { modality: 'HYBRID', latitude: 0, longitude: 0, address: 'Stored address', deliveryZones: ['Unknown'], name: 'Changed' });
  } finally { globalThis.fetch = original; }
});

test('fresh drafts restore persisted state on reopen/business change without mutation or inferred mode', () => {
  const first = locationDraft(stored);
  first.modality = 'ONLINE'; first.location.address = 'Unsaved'; first.zones.push('Unsaved');
  const reopened = locationDraft(stored);
  assert.equal(reopened.modality, 'HYBRID');
  assert.equal(reopened.location.address, 'Stored address');
  assert.deepEqual(reopened.zones, []);
  assert.equal(stored.address, 'Stored address');
  assert.equal(locationDraft({ ...stored, modality: 'ONLINE' }).modality, 'ONLINE');
  assert.equal(locationDraft({ ...stored, id: 'other', address: 'Other' }).location.address, 'Other');
});

test('save scope prevents duplicate submits and only publishes confirmed active-session success', async () => {
  const scope = createLocationSaveScope();
  let resolve!: (value: Business) => void;
  let signal: AbortSignal | undefined;
  const accepted: Business[] = [];
  const pending = scope.save((value) => { signal = value; return new Promise<Business>((done) => { resolve = done; }); }, (value) => accepted.push(value));
  assert.equal(await scope.save(async () => stored, () => assert.fail('Duplicate write')), false);
  assert.equal(accepted.length, 0);
  scope.dispose();
  assert.equal(signal?.aborted, true);
  resolve(stored);
  assert.equal(await pending, false);
  assert.equal(accepted.length, 0);
  const next = createLocationSaveScope();
  await assert.rejects(next.save(async () => { throw new Error('Failed save'); }, () => assert.fail('Failed write published')), /Failed save/);
  assert.equal(await next.save(async () => stored, (value) => accepted.push(value)), true);
  assert.deepEqual(accepted, [stored]);
  next.dispose();
});

test('rendered mode fields expose map for physical/hybrid, zones for online/hybrid and no default selected coordinate', () => {
  for (const modality of ['PHYSICAL', 'HYBRID', 'ONLINE'] as const) {
    const html = renderToStaticMarkup(createElement(BusinessLocationFields, { value: {
      modality, location: { latitude: null, longitude: null, address: '' }, zones: ['Custom'] }, onChange: () => undefined }));
    assert.equal(html.includes('Mapa para seleccionar ubicación'), modality !== 'ONLINE');
    assert.equal(html.includes('Zonas de entrega'), modality !== 'PHYSICAL');
    assert.equal(html.includes('Aún no has seleccionado un punto.'), modality !== 'ONLINE');
  }
});
