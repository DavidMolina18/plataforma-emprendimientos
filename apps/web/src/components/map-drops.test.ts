import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMapExplorerSession, updateDropMarker } from './map-explorer-map';
import type { MapBusiness } from '../lib/map-businesses';
import type { ExplorerState } from './map-explorer';

class Element {
  dataset: Record<string, string> = {};
  style = { transform: 'translate(123px, 456px)' };
  className = '';
  textContent = '';
  attrs: Record<string, string> = {};
  children: Element[] = [];
  parent?: Element;
  onerror?: () => void;
  ownerDocument = { createElement: () => new Element() };
  setAttribute(key: string, value: string) { this.attrs[key] = value; }
  appendChild(child: Element) { this.children.push(child); child.parent = this; }
  replaceChildren(child: Element) { this.children = []; this.appendChild(child); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this); }
  querySelector(query: string): Element | null {
    const key = query === '[data-avatar]' ? 'avatar' : 'dropHalo';
    return this.children.find((child) => key in child.dataset) ?? null;
  }
}
test('retained markers update titles/images, preserve image fallback and lose halo exactly at expiry', () => {
  const root = new Element();
  const expires = '2026-12-01T12:00:00Z';
  const end = Date.parse(expires);
  const row = { id: 'b', name: 'Business', logo_image: 'https://example.test/logo.png',
    active_drop_title: 'Primera oferta', active_drop_expires_at: expires } as MapBusiness;
  updateDropMarker(root as unknown as HTMLElement, row, end - 1);
  const halo = root.querySelector('[data-drop-halo]')!;
  assert.match(halo.className, /motion-safe:animate-pulse/);
  assert.equal(root.style.transform, 'translate(123px, 456px)');
  const avatar = root.querySelector('[data-avatar]')!;
  avatar.children[0].onerror!();
  updateDropMarker(root as unknown as HTMLElement, row, end - 1);
  assert.equal(root.querySelector('[data-avatar]'), avatar);
  assert.equal(avatar.textContent, 'Bu');
  updateDropMarker(root as unknown as HTMLElement, { ...row, name: 'Changed', logo_image: 'javascript:bad', active_drop_title: 'Nueva oferta' }, end - 1);
  assert.match(root.attrs['aria-label'], /Nueva oferta/);
  assert.equal(root.querySelector('[data-avatar]')?.textContent, 'Ch');
  updateDropMarker(root as unknown as HTMLElement, row, end);
  assert.equal(root.querySelector('[data-drop-halo]'), null);
  assert.doesNotMatch(root.attrs['aria-label'], /Drop activo/);
});

test('stationary native session updates retained pins and removes expired active-only source rows without movement', () => {
  const originals = Object.fromEntries(['window', 'document', 'ResizeObserver'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const originalNow = Date.now;
  const expires_at = '2026-12-01T12:00:00Z';
  let now = Date.parse(expires_at) - 1000;
  Date.now = () => now;
  let nextTimer = 0;
  const timers = new Map<number, () => void>();
  const listeners = new Map<string, Set<() => void>>();
  const host = {
    matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout(fn: () => void) { const id = ++nextTimer; timers.set(id, fn); return id; },
    clearTimeout(id: number) { timers.delete(id); },
    addEventListener(name: string, fn: () => void) { const set = listeners.get(name) ?? new Set(); set.add(fn); listeners.set(name, set); },
    removeEventListener(name: string, fn: () => void) { listeners.get(name)?.delete(fn); },
  };
  const document = { ...host, createElement: () => new Element() };
  const markers: FakeMarker[] = [];
  class FakeMarker {
    removed = false;
    constructor(public options: { element: Element }) { markers.push(this); }
    setLngLat() { return this; }
    setOffset() { return this; }
    addTo() { return this; }
    getElement() { return this.options.element; }
    remove() { this.removed = true; }
  }
  let native!: FakeMap;
  class FakeMap {
    handlers = new Map<string, Set<() => void>>();
    data = { features: [] as { properties: { id: string }; geometry: { type: string; coordinates: number[] } }[] };
    constructor() { native = this; }
    on(name: string, fn: () => void) { const set = this.handlers.get(name) ?? new Set(); set.add(fn); this.handlers.set(name, set); }
    off(name: string, fn: () => void) { this.handlers.get(name)?.delete(fn); }
    emit(name: string) { for (const fn of this.handlers.get(name) ?? []) fn(); }
    getStyle() { return { layers: [] }; }
    addControl() {}
    addSource(id: string, source: { data: FakeMap['data'] }) { if (id === 'discovery-businesses') this.data = source.data; }
    addLayer() {}
    removeLayer() {}
    removeSource() {}
    getSource(id: string) { return { setData: (data: typeof this.data) => { if (id === 'discovery-businesses') this.data = data; } }; }
    isSourceLoaded() { return true; }
    getCenter() { return { lng: 0 }; }
    querySourceFeatures() { return this.data.features; }
    project() { return { x: 50, y: 50 }; }
    flyTo() {}
    resize() {}
    remove() {}
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: document });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() {} } });
  const row = { id: 'b', name: 'Business', logo_image: null, modality: 'PHYSICAL', lat: 0, lng: 0,
    active_drop_title: 'Original title', active_drop_expires_at: expires_at } as MapBusiness;
  const input = (value: MapBusiness) => ({ location: { lat: 0, lng: 0 }, radiusKm: 3 as const,
    state: { rows: [value], loading: false, error: null } });
  const states: ExplorerState[] = [];
  let session: ReturnType<typeof createMapExplorerSession> | undefined;
  try {
    session = createMapExplorerSession({ clientWidth: 100, clientHeight: 100 } as HTMLElement,
      { Map: FakeMap, Marker: FakeMarker, setWorkerUrl() {}, NavigationControl: class {}, AttributionControl: class {} } as unknown as typeof import('maplibre-gl'),
      { categoryId: null, search: '' }, { publish: (state) => states.push(state), select() {}, failure() { assert.fail('unexpected failure'); } }, input(row));
    native.emit('load');
    native.emit('render');
    const pin = markers.find((marker) => marker.options.element.attrs['aria-label']?.startsWith('Ver Business'))!;
    assert.ok(pin.options.element.querySelector('[data-drop-halo]'));
    session.setNearby(input({ ...row, active_drop_title: 'Replacement title' }));
    assert.match(pin.options.element.attrs['aria-label'], /Replacement title/);
    assert.equal(pin.removed, false);
    now = Date.parse(expires_at);
    for (const fn of [...timers.values()]) fn();
    assert.equal(pin.options.element.querySelector('[data-drop-halo]'), null);
    assert.equal(pin.removed, false);
    assert.equal(states.at(-1)?.rows.length, 1);
    session.setFilters({ categoryId: null, search: '', dropsOnly: true });
    assert.equal(pin.removed, true);
    assert.equal(states.at(-1)?.rows.length, 0);
    assert.equal(native.data.features.length, 0);
    session.dispose();
    assert.equal(timers.size, 0);
    assert.equal([...listeners.values()].every((set) => set.size === 0), true);
  } finally {
    session?.dispose();
    Date.now = originalNow;
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
    }
  }
});
