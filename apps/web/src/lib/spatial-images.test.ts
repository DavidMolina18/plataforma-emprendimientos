import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { mapBusinessSchema, fetchMapBusinesses } from './map-businesses';
import { fetchNearbyBusinesses, nearbyMapRows } from './nearby-businesses';

const row = { id: 'one', name: 'One', slug: 'one', tagline: 'Local',
  logo_image: 'https://example.test/logo.png', cover_image: 'https://example.test/cover.png',
  modality: 'PHYSICAL', address: null, delivery_zones: [], category_id: 'food',
  category_name: 'Food', category_slug: 'food', lng: 0, lat: 0, distance_meters: 0 };

test('canonical image fields cross the spatial HTTP boundary intact', async () => {
  const rows = await fetchMapBusinesses({ minLng: 0, minLat: 0, maxLng: 1, maxLat: 1 },
    { categoryId: null, search: '' }, new AbortController().signal,
    async () => new Response(JSON.stringify({ success: true, data: [row] })));
  assert.deepEqual(rows, [row]);
});

test('historical aliases normalize once; canonical null wins and malformed canonical data fails', () => {
  const { logo_image, cover_image, ...rest } = row;
  const legacy = { ...rest, logo_url: logo_image, cover_url: cover_image };
  assert.deepEqual(mapBusinessSchema.parse(legacy), row);
  const normalized = mapBusinessSchema.parse({ ...legacy, logo_image: null, cover_image: null });
  assert.equal(normalized.logo_image, null);
  assert.equal(normalized.cover_image, null);
  assert.equal('logo_url' in normalized, false);
  assert.equal(mapBusinessSchema.safeParse({ ...legacy, logo_image: 42 }).success, false);
  assert.equal(mapBusinessSchema.safeParse(rest).success, false);
});

test('nearby converts exact RPC rows to the canonical map contract without losing images, coordinates or distance', async () => {
  const rows = await fetchNearbyBusinesses({ location: { lat: 0, lng: 0 }, radiusKm: 1, categoryId: null, search: '' },
    new AbortController().signal, async () => Response.json({ success: true, data: [row] }));
  assert.deepEqual(nearbyMapRows(rows), [row]);
});

test('production marker and preview consume canonical image fields', () => {
  const marker = readFileSync(new URL('../components/map-explorer-map.ts', import.meta.url), 'utf8');
  const preview = readFileSync(new URL('../components/MapExplorer.tsx', import.meta.url), 'utf8');
  assert.match(marker, /safeMapImage\(row\.logo_image\)/);
  assert.match(preview, /safeMapImage\(selected\.cover_image\)/);
  assert.doesNotMatch(marker + preview, /\.logo_url|\.cover_url/);
});
