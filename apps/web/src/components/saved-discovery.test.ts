import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savedBusinesses, retainedSelection } from '../lib/saved-businesses';
import { catalogDiscoveryRows, emptyNearbyState } from './nearby-discovery';
import { onlineBusinesses, mapFeatures, type ExplorerState } from './map-explorer';
import { dropRows } from '../lib/business-drops';
import { nearbyBusinessSchema, nearbyMapRows } from '../lib/nearby-businesses';
import { createMapExplorerSession } from './map-explorer-map';
import type { Business } from '../types/business';
import type { MapBusiness } from '../lib/map-businesses';

test('saved intersection composes with category/search/drop expiry; disabled is identity and zero saved is empty', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  const rows = [
    { id: 'one', name: 'Coffee One', category_id: 'food', active_drop_title: 'Today', active_drop_expires_at: '2026-12-05T13:00:00Z' },
    { id: 'two', name: 'Coffee Two', category_id: 'food' },
    { id: 'three', name: 'Other', category_id: 'art' },
  ] as Business[];
  const filtered = dropRows(catalogDiscoveryRows(rows, { categoryId: 'food', search: 'Coffee' }, emptyNearbyState()), true, now);
  assert.deepEqual(savedBusinesses(filtered, new Set(['one', 'three'])).map((row) => row.id), ['one']);
  assert.equal(savedBusinesses(rows, null), rows);
  assert.deepEqual(savedBusinesses(rows, new Set()), []);
  assert.deepEqual(savedBusinesses(dropRows(filtered, true, now + 3600000), new Set(['one'])), []);
});

test('nearby spatial/radius membership and distance ordering survive saved filtering; online rail intersects independently', () => {
  const rows = [nearbyBusinessSchema.parse({ id: 'near', name: 'Near', slug: 'near', modality: 'HYBRID', lat: 0, lng: 0, distance_meters: 10 }),
    nearbyBusinessSchema.parse({ id: 'far', name: 'Far', slug: 'far', modality: 'PHYSICAL', lat: 1, lng: 1, distance_meters: 300 })];
  const state = { ...emptyNearbyState(), rows, radiusKm: 1 as const, userLocation: { lat: 0, lng: 0 } };
  const ids = new Set(['near', 'far', 'outside-radius']);
  assert.deepEqual(savedBusinesses(catalogDiscoveryRows([], { categoryId: null, search: '' }, state), ids).map((row) => row.id), ['near', 'far']);
  assert.deepEqual(mapFeatures(savedBusinesses(nearbyMapRows(rows), new Set(['far']))).features.map((row) => row.id), ['far']);
  const online = [{ id: 'digital', name: 'Digital', status: 'APPROVED', modality: 'ONLINE', category_id: 'art' },
    { id: 'physical', name: 'Physical', status: 'APPROVED', modality: 'PHYSICAL' }] as Business[];
  assert.deepEqual(savedBusinesses(onlineBusinesses(online, { categoryId: 'art', search: 'Digital' }), new Set(['digital'])).map((row) => row.id), ['digital']);
  assert.deepEqual(savedBusinesses(onlineBusinesses(online, { categoryId: null, search: '' }), new Set()), []);
});

test('actual native session republishes clustered source/pins/selection on saved changes without camera/request reset', async () => {
  const originals = Object.fromEntries(['window', 'document', 'ResizeObserver'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  class Element {
    dataset: Record<string, string> = {};
    style: Record<string, string> = {};
    className = '';
    textContent = '';
    attrs: Record<string, string> = {};
    children: Element[] = [];
    onclick?: (event: { stopPropagation(): void }) => void;
    ownerDocument = { createElement: () => new Element() };
    setAttribute(key: string, value: string) { this.attrs[key] = value; }
    appendChild(child: Element) { this.children.push(child); }
    querySelector() { return null; }
    replaceChildren() {}
    remove() {}
  }
  const markers: Marker[] = [];
  class Marker {
    removed = false;
    constructor(public options: { element: Element }) { markers.push(this); }
    setLngLat() { return this; }
    setOffset() { return this; }
    addTo() { return this; }
    getElement() { return this.options.element; }
    remove() { this.removed = true; }
  }
  let native!: Native;
  let cameraChanges = 0;
  class Native {
    handlers = new Map<string, Set<() => void>>();
    data = mapFeatures([]);
    clustered = false;
    constructor() { native = this; }
    on(name: string, fn: () => void) { const set = this.handlers.get(name) ?? new Set(); set.add(fn); this.handlers.set(name, set); }
    off(name: string, fn: () => void) { this.handlers.get(name)?.delete(fn); }
    emit(name: string) { for (const fn of this.handlers.get(name) ?? []) fn(); }
    getStyle() { return { layers: [] }; }
    addControl() {}
    addSource(id: string, source: { data: Native['data']; cluster?: boolean }) {
      if (id === 'discovery-businesses') { this.data = source.data; this.clustered = Boolean(source.cluster); }
    }
    addLayer() {}
    removeLayer() {}
    removeSource() {}
    getSource(id: string) { return {
      setData: (data: Native['data']) => { if (id === 'discovery-businesses') this.data = data; },
      getClusterExpansionZoom: async () => 15,
    }; }
    isSourceLoaded() { return true; }
    getCenter() { return { lng: 0 }; }
    querySourceFeatures() {
      return this.data.features.length > 1 ? [{
        geometry: { type: 'Point', coordinates: [0, 0] },
        properties: { cluster_id: 1, point_count: this.data.features.length },
      }] : this.data.features;
    }
    getBounds() { return { getWest: () => -1, getEast: () => 1, getSouth: () => -1, getNorth: () => 1 }; }
    project() { return { x: 50, y: 50 }; }
    flyTo() { cameraChanges++; }
    easeTo() { cameraChanges++; }
    stop() {}
    resize() {}
    remove() {}
  }
  const listeners = new Map<string, Set<() => void>>();
  const host = {
    matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout, clearTimeout,
    addEventListener(name: string, fn: () => void) { const set = listeners.get(name) ?? new Set(); set.add(fn); listeners.set(name, set); },
    removeEventListener(name: string, fn: () => void) { listeners.get(name)?.delete(fn); },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { ...host, createElement: () => new Element() } });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() {} } });
  const rows = ['one', 'two'].map((id) => ({
    id, name: id, modality: 'PHYSICAL', lat: 0, lng: 0, logo_image: null,
  })) as MapBusiness[];
  let selected: MapBusiness | null = null;
  const states: ExplorerState[] = [];
  let requests = 0;
  let session: ReturnType<typeof createMapExplorerSession> | undefined;
  try {
    session = createMapExplorerSession({ clientWidth: 100, clientHeight: 100 } as HTMLElement,
      { Map: Native, Marker, setWorkerUrl() {}, NavigationControl: class {}, AttributionControl: class {} } as unknown as typeof import('maplibre-gl'),
      { categoryId: null, search: '' }, {
        publish: (state) => { states.push(state); selected = retainedSelection(selected, state.rows); },
        select: (row) => { selected = row; }, failure: () => assert.fail('unexpected map failure'),
        request: async () => { requests++; return rows; },
      }, { location: { lat: 0, lng: 0 }, radiusKm: 3, state: { rows, loading: false, error: null } });
    native.emit('load');
    native.emit('render');
    assert.equal(native.clustered, true);
    assert.deepEqual(native.data.features.map((row) => row.id), ['one', 'two']);
    const cluster = markers.find((pin) => pin.options.element.attrs['aria-label']?.includes('grupo'))!;
    const cameraBefore = cameraChanges;
    session.setSaved(new Set(['one']));
    assert.equal(cluster.removed, true);
    assert.deepEqual(native.data.features.map((row) => row.id), ['one']);
    const pin = markers.find((pin) => !pin.removed && pin.options.element.attrs['aria-label'] === 'Ver one')!;
    pin.options.element.onclick?.({ stopPropagation() {} });
    assert.equal((selected as MapBusiness | null)?.id, 'one');
    session.setSaved(new Set(['one']));
    assert.equal(pin.removed, false);
    session.setSaved(new Set());
    assert.equal(pin.removed, true);
    assert.equal(selected, null);
    assert.equal(native.data.features.length, 0);
    session.setSaved(new Set(['one'])); // rollback restores the same membership, not a request.
    assert.deepEqual(states.at(-1)?.rows.map((row) => row.id), ['one']);
    assert.equal(cameraChanges, cameraBefore);
    assert.equal(requests, 0);
    session.setSaved(null); // logout/disabled filter returns ordinary discovery.
    assert.deepEqual(native.data.features.map((row) => row.id), ['one', 'two']);
    session.setNearby(null);
    session.setSaved(new Set(['two']));
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(requests, 1);
    assert.deepEqual(native.data.features.map((row) => row.id), ['two'], 'viewport response uses latest saved membership');
    session.dispose();
    const count = states.length;
    session.setSaved(new Set(['one']));
    assert.equal(states.length, count);
    assert.equal([...listeners.values()].every((set) => set.size === 0), true);
  } finally {
    session?.dispose();
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
    }
  }
});
