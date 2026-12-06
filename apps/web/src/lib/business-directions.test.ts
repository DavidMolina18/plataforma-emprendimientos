import assert from 'node:assert/strict';
import { test } from 'node:test';
import { businessDirections, mapDestination } from './business-directions';
import { nearbyBusinessSchema, nearbyMapRows } from './nearby-businesses';
import { fetchBusinessBySlug, fetchApprovedBusinesses } from './api';
import { catalogDiscoveryRows, emptyNearbyState } from '../components/nearby-discovery';
import type { CatalogBusiness } from '../types/business';

test('exact coordinate templates preserve zero, negative numbers and prefer real coordinates to address', () => {
  assert.deepEqual(businessDirections({ modality: 'HYBRID', latitude: 0, longitude: -73.5, address: 'Elsewhere' }), {
    google: 'https://www.google.com/maps/dir/?api=1&destination=0,-73.5',
    waze: 'https://waze.com/ul?ll=0,-73.5&navigate=yes',
  });
  assert.ok(businessDirections({ latitude: -90, longitude: 180 }));
});

test('exact encoded address fallback never invents coordinates; ONLINE never has directions', () => {
  const address = ' Calle 1 & Café #2 ';
  assert.deepEqual(businessDirections({ address, latitude: 0, longitude: null }), {
    google: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`,
    waze: `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`,
  });
  for (const location of [
    {}, { latitude: 0 }, { latitude: NaN, longitude: 2 }, { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: Infinity }, { latitude: 0, longitude: -181 }, { address: '   ' },
    { modality: 'ONLINE' as const, latitude: 0, longitude: 0, address: 'Calle 1' },
  ]) assert.equal(businessDirections(location), null);
});

test('actual nearby -> catalog/card and map adapter preserve authentic canonical and RPC coordinates', () => {
  const row = nearbyBusinessSchema.parse({
    id: 'one', name: 'One', slug: 'one', modality: 'PHYSICAL', lat: 0, lng: 0,
    address: 'Calle Real', category_id: 'food',
  });
  const nearby = { ...emptyNearbyState(), userLocation: { lat: 4, lng: -70 }, rows: [row] };
  const card: CatalogBusiness = catalogDiscoveryRows([], { categoryId: null, search: '' }, nearby)[0];
  assert.equal(card.latitude, 0);
  assert.equal(card.longitude, 0);
  assert.equal(card.address, 'Calle Real');
  assert.deepEqual(businessDirections(card), businessDirections(mapDestination(nearbyMapRows([row])[0])));
});

test('main list and detail transport preserve real canonical destinations through public contracts', async () => {
  const business = {
    id: 'one', name: 'One', slug: 'one', tagline: '', story: '', whatsapp: '123',
    category_id: 'food', logo_image: null, cover_image: null, views_count: null,
    status: 'APPROVED', created_at: null, updated_at: null,
    modality: 'HYBRID', latitude: 0, longitude: -70, address: 'Real',
  };
  const original = globalThis.fetch;
  const send = async () => new Response(JSON.stringify({ success: true, data: [business] }));
  try {
    globalThis.fetch = send;
    const rows = await fetchApprovedBusinesses();
    const card = catalogDiscoveryRows(rows, { categoryId: null, search: '' }, emptyNearbyState())[0];
    const detail = await fetchBusinessBySlug('one', async () =>
      new Response(JSON.stringify({ success: true, data: business })));
    assert.deepEqual(businessDirections(card), businessDirections(detail!));
    assert.equal(card.latitude, 0);
    assert.equal(detail?.longitude, -70);
  } finally { globalThis.fetch = original; }
});
