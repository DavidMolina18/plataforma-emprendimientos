import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { formatDistance } from '../lib/formatDistance';
import { fetchNearbyBusinesses, nearbyBusinessSchema, nearbyMapRows, nearbyQuery, type NearbyQuery } from '../lib/nearby-businesses';
import { catalogDiscoveryRows, createNearbyDiscovery, emptyNearbyState, type NearbyState } from './nearby-discovery';
import { createMapExplorerSession } from './map-explorer-map';
import { radiusCircle, type NearbyMapInput } from './nearby-map';
import { approvedContact, mapFeatures, visibleMarkerTargets, type ExplorerState } from './map-explorer';
import type { MapBusiness } from '../lib/map-businesses';
import type { Business } from '../types/business';

const query: NearbyQuery = { location: { lat: 0, lng: 0 }, radiusKm: 3, categoryId: null, search: '' };
const rpcBusiness = { id: 'c1234567-1234-4234-8234-123456789abc', name: 'One', slug: 'one', tagline: '',
  category_id: 'd1234567-1234-4234-8234-123456789abc', category_name: 'Food', category_slug: 'food',
  logo_image: null, cover_image: null, address: null, delivery_zones: [],
  modality: 'PHYSICAL' as const, lat: 0, lng: 0, distance_meters: 350 };
const business = nearbyBusinessSchema.parse(rpcBusiness);
const fullBusiness: Business = { ...business, category_id: rpcBusiness.category_id,
  story: 'A real catalog story', whatsapp: '+573001234567', views_count: 0,
  status: 'APPROVED', created_at: null, updated_at: null };

test('distance formatter handles missing, invalid and meter/kilometer boundaries', () => {
  for (const value of [undefined, null, NaN, Infinity, -1]) assert.equal(formatDistance(value), null);
  for (const [value, expected] of [[0, 'A 0 m'], [345, 'A 350 m'], [999, 'A 1000 m'], [1000, 'A 1.0 km'], [2400, 'A 2.4 km']] as const) {
    assert.equal(formatDistance(value), expected);
  }
});

test('nearby boundary preserves query semantics, public credentials, order and zero coordinates', async () => {
  assert.deepEqual(Object.fromEntries(new URLSearchParams(nearbyQuery({ ...query, radiusKm: null }))), { lat: '0', lng: '0' });
  const signal = new AbortController().signal;
  const rows = await fetchNearbyBusinesses({ ...query, categoryId: 'a/b', search: ' café & tea ' }, signal, async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.pathname, '/api/v1/businesses/nearby');
    assert.deepEqual(Object.fromEntries(url.searchParams), { lat: '0', lng: '0', radiusKm: '3', categoryId: 'a/b', search: 'café & tea' });
    assert.equal(init?.signal, signal);
    assert.equal(init?.credentials, 'omit');
    return Response.json({ success: true, data: [{ ...rpcBusiness, id: 'far', distance_meters: 900 }, rpcBusiness] });
  });
  assert.deepEqual(rows.map((row) => row.id), [business.id, 'far']);
  assert.equal(nearbyMapRows(rows)[0].lng, 0);
});

test('nearby boundary rejects malformed identities, spatial data and envelope without requiring detail fields', async () => {
  for (const body of [null, {}, { success: false, data: [] }, { success: true, data: [{ distance_meters: 1 }] },
    ...[{ id: '' }, { id: ' ' }, { id: null }, { name: '' }, { slug: '' }, { lat: 91 }, { lat: '0' },
      { lng: -181 }, { lat: null }, { lng: null }, { modality: 'ONLINE' }, { distance_meters: -1 },
      { distance_meters: '0' }, { logo_image: 12 }, { category_name: 12 }, { delivery_zones: ['valid', 12] }]
      .map((override) => ({ success: true, data: [{ ...rpcBusiness, ...override }] }))]) {
    await assert.rejects(fetchNearbyBusinesses(query, new AbortController().signal, async () => Response.json(body)), /compatible/);
  }
  for (const key of ['id', 'name', 'slug', 'lat', 'lng', 'modality']) {
    const malformed: Record<string, unknown> = { ...rpcBusiness };
    delete malformed[key];
    assert.equal(nearbyBusinessSchema.safeParse(malformed).success, false, key);
  }
  for (const key of ['lat', 'lng', 'distance_meters']) {
    for (const value of [NaN, Infinity, -Infinity]) {
      assert.equal(nearbyBusinessSchema.safeParse({ ...rpcBusiness, [key]: value }).success, false, `${key}: ${value}`);
    }
  }
  await assert.rejects(fetchNearbyBusinesses(query, new AbortController().signal, async () => Response.json({}, { status: 503 })), /503/);
  await assert.rejects(fetchNearbyBusinesses(query, new AbortController().signal, async () => new Response('bad json')));
  assert.deepEqual(await fetchNearbyBusinesses(query, new AbortController().signal, async () => Response.json({ success: true, data: [] })), []);
});

test('exact RPC rows serve radius 1 and all-city grid, map features and pins in stable distance order', async () => {
  const filters = { categoryId: null, search: '' };
  for (const radiusKm of [1, null] as const) {
    const rows = await fetchNearbyBusinesses({ ...query, radiusKm }, new AbortController().signal, async (input) => {
      assert.equal(new URL(String(input)).searchParams.get('radiusKm'), radiusKm === null ? null : '1');
      return Response.json({ success: true, data: [
        { ...rpcBusiness, id: 'far', distance_meters: 900 },
        { ...rpcBusiness, id: 'tie-a', distance_meters: 350 },
        { ...rpcBusiness, id: 'zero', lat: 0, lng: 0, distance_meters: 0 },
        { ...rpcBusiness, id: 'tie-b', distance_meters: 350 },
      ] });
    });
    const grid = catalogDiscoveryRows([], filters, { ...emptyNearbyState(), userLocation: query.location, rows });
    assert.equal(grid, rows);
    assert.deepEqual(rows.map((row) => row.id), ['zero', 'tie-a', 'tie-b', 'far']);
    assert.deepEqual(rows[0].category, { id: rpcBusiness.category_id, name: 'Food', slug: 'food' });
    assert.deepEqual([rows[0].lat, rows[0].lng, rows[0].latitude, rows[0].longitude, rows[0].distance_meters], [0, 0, 0, 0, 0]);
    assert.equal(grid[0].name, 'One');
    assert.equal(formatDistance(grid[0].distance_meters), 'A 0 m');
    const mapped = nearbyMapRows(rows);
    assert.deepEqual(mapped.map((row) => row.id), grid.map((row) => row.id));
    assert.deepEqual(mapped.map((row) => row.distance_meters), [0, 350, 350, 900]);
    const features = mapFeatures(mapped).features;
    assert.deepEqual(features.map((feature) => feature.id), grid.map((row) => row.id));
    assert.deepEqual(visibleMarkerTargets(features, mapped).map((pin) => pin.id), grid.map((row) => row.id));
    assert.deepEqual(features[0].geometry.coordinates, [rows[0].longitude, rows[0].latitude]);
  }
});

test('nullable and omitted presentation data normalize without inventing details, contacts or distance', async () => {
  const sparse = { id: rpcBusiness.id, name: rpcBusiness.name, slug: rpcBusiness.slug,
    modality: 'HYBRID', lat: 0, lng: 0 };
  const rows = await fetchNearbyBusinesses(query, new AbortController().signal, async () => Response.json({ success: true, data: [
    { ...rpcBusiness, tagline: null, logo_image: null, cover_image: null, address: null,
      delivery_zones: null, category_id: null, category_name: null, category_slug: null, distance_meters: null },
    sparse,
    { ...sparse, category_id: rpcBusiness.category_id, category_name: null, category_slug: null },
  ] }));
  for (const row of rows) {
    assert.equal(row.tagline, '');
    assert.equal(row.logo_image, null);
    assert.equal(row.cover_image, null);
    assert.equal(row.address, null);
    assert.deepEqual(row.delivery_zones, []);
    for (const key of ['story', 'whatsapp', 'status', 'created_at', 'updated_at', 'views_count']) {
      assert.equal(key in row, false, key);
    }
    assert.equal(approvedContact(row.id, rows), null);
  }
  assert.equal(rows[0].category, null);
  assert.equal(rows[1].category, null);
  assert.deepEqual(rows[2].category, { id: rpcBusiness.category_id, name: '', slug: '' });
  assert.equal(rows[0].distance_meters, null);
  assert.equal(rows[1].distance_meters, undefined);
  assert.deepEqual(nearbyMapRows(rows).map((row) => row.distance_meters), [null, undefined, undefined]);
  assert.equal(mapFeatures(nearbyMapRows(rows)).features.length, 3);
  assert.equal(approvedContact(fullBusiness.id, [fullBusiness]), '573001234567');
  assert.equal(approvedContact(fullBusiness.id, [{ ...fullBusiness, status: 'PENDING' }]), null);
});

function geolocationHarness() {
  const calls: { success: PositionCallback; error: PositionErrorCallback | null; options?: PositionOptions }[] = [];
  return { calls, api: { getCurrentPosition(success: PositionCallback, error: PositionErrorCallback | null = null, options?: PositionOptions) { calls.push({ success, error, options }); } },
    success(index = 0) { calls[index].success({ coords: { latitude: 0, longitude: 0 } } as GeolocationPosition); },
    error(code: number, index = 0) { calls[index].error?.({ code } as GeolocationPositionError); } };
}

test('geolocation is explicit, errors are distinct, reset/disposal reject stale callbacks', () => {
  const states: NearbyState[] = [];
  const geo = geolocationHarness();
  const session = createNearbyDiscovery((state) => states.push(state), query);
  assert.equal(geo.calls.length, 0);
  session.locate();
  assert.match(states.at(-1)!.error!, /no admite/);
  for (const [code, message] of [[1, /denegado/], [2, /obtener/], [3, /demasiado/]] as const) {
    session.locate(geo.api); assert.equal(states.at(-1)?.isLocating, true);
    geo.error(code, geo.calls.length - 1);
    assert.match(states.at(-1)!.error!, message);
    assert.equal(states.at(-1)?.userLocation, null);
    assert.equal(states.at(-1)?.isLocating, false);
  }
  session.locate(geo.api);
  session.reset(); const count = states.length;
  geo.success(3); geo.error(1, 3);
  assert.equal(states.length, count);
  session.locate(geo.api); session.dispose(); const afterDispose = states.length;
  geo.success(4); geo.error(3, 4); session.reset(); session.locate(geo.api);
  assert.equal(states.length, afterDispose);
});

test('nearby requests preserve server filtering, cancel stale success/error and reset radius', async () => {
  const states: NearbyState[] = [];
  const pending: { query: NearbyQuery; signal: AbortSignal; resolve(rows: typeof business[]): void; reject(error: Error): void }[] = [];
  const session = createNearbyDiscovery((state) => states.push(state), query, (next, signal) =>
    new Promise((resolve, reject) => pending.push({ query: next, signal, resolve, reject })));
  const geo = geolocationHarness();
  session.locate(geo.api); geo.success();
  assert.equal(pending[0].query.radiusKm, 3);
  assert.equal(geo.calls[0].options?.timeout, 10000);
  session.setFilters({ categoryId: 'other', search: 'not in local fields' });
  assert.equal(pending[0].signal.aborted, true);
  pending[0].resolve([business]); await Promise.resolve();
  assert.equal(states.at(-1)?.loading, true);
  session.setRadius(null);
  pending[1].reject(new Error('stale error')); await Promise.resolve();
  assert.equal(states.at(-1)?.error, null);
  assert.equal(pending[2].query.radiusKm, null);
  assert.equal(pending[2].query.search, 'not in local fields');
  pending[2].resolve([business]); await Promise.resolve();
  assert.equal(states.at(-1)?.rows[0].id, business.id);
  session.locate(geo.api); geo.error(1, 1);
  assert.equal(states.at(-1)?.rows[0].id, business.id);
  session.retry(); pending[3].reject(new Error('current failure')); await Promise.resolve();
  assert.equal(states.at(-1)?.error, 'current failure');
  session.retry(); session.reset(); const count = states.length;
  assert.equal(pending[4].signal.aborted, true);
  pending[4].resolve([business]); await Promise.resolve();
  assert.equal(states.length, count);
  assert.equal(states.at(-1)?.radiusKm, 3);
  assert.equal(states.at(-1)?.userLocation, null);
  session.dispose();
});

test('grid and map share server rows without catalog search reinterpretation and preserve approved contacts', () => {
  const state = { ...emptyNearbyState(), userLocation: query.location, rows: [business] };
  const filters = { categoryId: 'other', search: 'server matching beyond local fields' };
  assert.equal(catalogDiscoveryRows([], filters, state), state.rows);
  assert.deepEqual(nearbyMapRows(state.rows).map((row) => row.id), state.rows.map((row) => row.id));
  assert.deepEqual(catalogDiscoveryRows([fullBusiness], filters, emptyNearbyState()), []);
  const catalogSource = readFileSync(new URL('./CatalogExplorer.tsx', import.meta.url), 'utf8');
  const mapSource = readFileSync(new URL('./MapExplorer.tsx', import.meta.url), 'utf8');
  const cardSource = readFileSync(new URL('./BusinessCard.tsx', import.meta.url), 'utf8');
  assert.match(catalogSource, /catalogDiscoveryRows\(/);
  assert.match(catalogSource, /businesses=\{businesses\} dropsOnly=\{dropsOnly\} nearby=\{nearby.userLocation \? nearby : null\}/);
  assert.match(catalogSource, /onClick=\{\(\) => nearbySession.current\?\.locate\(navigator.geolocation\)\}/);
  assert.match(catalogSource, /Cerca de mí/);
  assert.match(catalogSource, /\[1, 3, 5, null\]/);
  assert.match(catalogSource, /Toda la ciudad/);
  assert.match(mapSource, /onlineBusinesses\(businesses,/);
  assert.match(mapSource, /approvedContact\(selected.id, nearby\?\.userLocation \? nearby.rows : businesses\)/);
  assert.match(cardSource, /formatDistance\(business.distance_meters\)/);
  assert.match(mapSource, /formatDistance\(selected.distance_meters\)/);
});

test('radius circle is closed, geographic and absent for city-wide mode', () => {
  const circle = radiusCircle({ lat: 60, lng: 10 }, 3);
  const ring = circle.features[0].geometry.coordinates[0];
  assert.equal(ring.length, 65);
  assert.deepEqual(ring[0], ring.at(-1));
  const radians = (value: number) => value * Math.PI / 180;
  for (const [lng, lat] of ring) {
    const a = Math.sin(radians(lat - 60) / 2) ** 2
      + Math.cos(radians(60)) * Math.cos(radians(lat)) * Math.sin(radians(lng - 10) / 2) ** 2;
    assert.ok(Math.abs(2 * 6371.0088 * Math.asin(Math.sqrt(a)) - 3) < 0.000001);
  }
  assert.deepEqual(radiusCircle(query.location, null).features, []);
});

function mapHarness() {
  const originals = Object.fromEntries(['window', 'document', 'ResizeObserver'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  class Element {
    style: Record<string, string> = {};
    attrs: Record<string, string> = {};
    children: Element[] = [];
    className = '';
    setAttribute(key: string, value: string) { this.attrs[key] = value; }
    appendChild(child: Element) { this.children.push(child); }
    replaceChildren() {}
  }
  const markers: FakeMarker[] = [];
  class FakeMarker {
    removed = 0;
    position: number[] = [];
    constructor(public options: { element: Element }) { markers.push(this); }
    setLngLat(value: number[]) { this.position = value; return this; }
    addTo() { return this; }
    remove() { this.removed++; }
  }
  const native: FakeMap[] = [];
  class FakeMap {
    handlers = new Map<string, Set<() => void>>();
    sources = new Map<string, { data: unknown; setData(value: unknown): void }>();
    layers = new Set<string>();
    camera: { center: number[]; zoom: number; duration: number; essential?: boolean }[] = [];
    stopped = 0;
    removed = 0;
    constructor() { native.push(this); }
    on(name: string, handler: () => void) { const set = this.handlers.get(name) ?? new Set(); set.add(handler); this.handlers.set(name, set); }
    off(name: string, handler: () => void) { this.handlers.get(name)?.delete(handler); }
    emit(name: string) { for (const handler of this.handlers.get(name) ?? []) handler(); }
    addControl() {}
    getStyle() { return { layers: [] }; }
    addSource(id: string, input: { data: unknown }) { this.sources.set(id, { data: input.data, setData(value: unknown) { this.data = value; } }); }
    getSource(id: string) { return this.sources.get(id); }
    removeSource(id: string) { this.sources.delete(id); }
    addLayer(input: { id: string }) { this.layers.add(input.id); }
    removeLayer(id: string) { this.layers.delete(id); }
    getBounds() { return { getWest: () => -1, getEast: () => 1, getSouth: () => -1, getNorth: () => 1 }; }
    getCenter() { return { lng: 0 }; }
    isSourceLoaded() { return true; }
    querySourceFeatures() { return []; }
    flyTo(options: FakeMap['camera'][number]) { this.camera.push(options); this.emit('moveend'); }
    stop() { this.stopped++; this.emit('moveend'); }
    resize() {}
    remove() { this.removed++; }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
  } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => new Element(), addEventListener() {}, removeEventListener() {},
  } });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() {} } });
  return { native, markers, library: { setWorkerUrl() {}, Map: FakeMap, Marker: FakeMarker, NavigationControl: class {}, AttributionControl: class {} } as unknown as typeof import('maplibre-gl'),
    restore() { for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
    } } };
}

const nearbyInput = (radiusKm: NearbyMapInput['radiusKm'] = 3): NearbyMapInput => ({ location: query.location, radiusKm,
  state: { rows: nearbyMapRows([business]), loading: false, error: null } });
const waitForTimer = () => new Promise((resolve) => setTimeout(resolve, 20));

test('nearby map accepts pre-load rows and owns source, camera, circle and user marker lifetime', async () => {
  const harness = mapHarness();
  let session: ReturnType<typeof createMapExplorerSession> | undefined;
  try {
    let requests = 0;
    const states: ExplorerState[] = [];
    session = createMapExplorerSession({ clientWidth: 100, clientHeight: 100 } as HTMLElement, harness.library, query, { publish: (state) => states.push(state),
      select() {}, failure() { assert.fail('unexpected failure'); }, request: async () => { requests++; return []; } }, nearbyInput());
    const map = harness.native[0];
    assert.equal(states.at(-1)?.rows[0].id, business.id);
    assert.equal(map.sources.size, 0, 'pre-load data must not install a source before style readiness');
    assert.equal(map.layers.size, 0);
    assert.equal(harness.markers.length, 0);
    map.emit('load'); await waitForTimer();
    assert.equal(requests, 0);
    assert.deepEqual(map.sources.get('discovery-businesses')?.data, { type: 'FeatureCollection', features: [{ type: 'Feature', id: business.id, properties: { id: business.id }, geometry: { type: 'Point', coordinates: [0, 0] } }] });
    assert.equal(map.camera[0].zoom, 13);
    assert.equal(map.camera[0].duration, 900);
    assert.notEqual(map.camera[0].essential, true);
    assert.deepEqual(map.camera[0].center, [0, 0]);
    assert.equal(harness.markers[0].options.element.attrs['aria-label'], 'Tu ubicación');
    assert.match(harness.markers[0].options.element.className, /#33ddff/);
    assert.match(harness.markers[0].options.element.children[0].className, /animate-ping/);
    session.setNearby(nearbyInput(1)); assert.equal(map.camera.at(-1)?.zoom, 14.5);
    session.setNearby(nearbyInput(5)); assert.equal(map.camera.at(-1)?.zoom, 12);
    session.setNearby(nearbyInput(null)); assert.equal(map.camera.at(-1)?.zoom, 12);
    assert.deepEqual(map.sources.get('nearby-radius')?.data, radiusCircle(query.location, null));
    const cameraCount = map.camera.length;
    session.setNearby(nearbyInput(null)); assert.equal(map.camera.length, cameraCount);
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {
      matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
      addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
    } });
    session.setNearby(nearbyInput(1)); assert.equal(map.camera.at(-1)?.duration, 0);
    session.retry(); session.setFilters({ categoryId: 'different', search: 'server-only' }); map.emit('moveend');
    await waitForTimer(); assert.equal(requests, 0);
    assert.equal(harness.markers.length, 1);
    session.setNearby(null);
    assert.equal(harness.markers[0].removed, 1);
    assert.equal(map.sources.has('nearby-radius'), false);
    assert.equal(map.layers.has('nearby-radius-fill'), false);
    assert.equal(map.layers.has('nearby-radius-line'), false);
    await waitForTimer(); assert.equal(requests, 1);
    session.setNearby(nearbyInput());
    assert.equal(harness.markers.length, 2);
    session.dispose(); session.dispose();
    assert.equal(harness.markers[1].removed, 1);
    assert.equal(map.sources.has('nearby-radius'), false);
    assert.equal(map.removed, 1);
  } finally { session?.dispose(); harness.restore(); }
});

test('switching source owner aborts viewport requests and rejects late success/error', async () => {
  const harness = mapHarness();
  let session: ReturnType<typeof createMapExplorerSession> | undefined;
  try {
    const pending: { signal: AbortSignal; resolve(rows: MapBusiness[]): void; reject(error: Error): void }[] = [];
    const states: ExplorerState[] = [];
    session = createMapExplorerSession({ clientWidth: 100, clientHeight: 100 } as HTMLElement, harness.library, query, {
      publish: (state) => states.push(state), select() {}, failure() { assert.fail('unexpected failure'); },
      request: (_bounds, _filters, signal) => new Promise((resolve, reject) => pending.push({ signal, resolve, reject })),
    });
    const map = harness.native[0]; map.emit('load'); await waitForTimer();
    assert.equal(pending.length, 1);
    session.setNearby(nearbyInput()); assert.equal(pending[0].signal.aborted, true);
    pending[0].resolve([]); await Promise.resolve();
    assert.equal(states.at(-1)?.rows[0].id, business.id);
    session.setNearby(null); await waitForTimer();
    session.setNearby(nearbyInput()); pending[1].reject(new Error('stale viewport failure')); await Promise.resolve();
    assert.equal(states.at(-1)?.error, null);
    session.setNearby(null); session.setNearby(nearbyInput()); await waitForTimer();
    assert.equal(pending.length, 2, 'queued viewport timer was canceled');
    const count = states.length;
    session.dispose(); session.setNearby(nearbyInput()); map.emit('moveend');
    assert.equal(states.length, count);
  } finally { session?.dispose(); harness.restore(); }
});
