import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BusinessHoursBadge, BusinessWeeklyHours, HoursPill, WeeklyHoursDisplay } from './BusinessHours';
import { evaluateBusinessHours, openBusinesses } from '../lib/business-hours';
import { watchDropClock, dropRows } from '../lib/business-drops';
import { savedBusinesses, retainedSelection } from '../lib/saved-businesses';
import { catalogDiscoveryRows, emptyNearbyState } from './nearby-discovery';
import { mapFeatures, onlineBusinesses, type ExplorerState } from './map-explorer';
import { nearbyMapRows, nearbyBusinessSchema } from '../lib/nearby-businesses';
import { createMapExplorerSession } from './map-explorer-map';
import type { Business, CatalogBusiness } from '../types/business';
import type { MapBusiness } from '../lib/map-businesses';

const now = Date.parse('2026-12-07T15:00:00Z');
const opening_hours = { mon: [{ open: '09:00', close: '11:00' }] };

test('grid, nearby, physical features and online compose the same local hours predicate, never RPC state', () => {
  const rows = [
    { id: 'open', name: 'Coffee', category_id: 'food', opening_hours, is_open_now: false },
    { id: 'closed', name: 'Coffee closed', category_id: 'food', opening_hours: { mon: [] }, is_open_now: true },
    { id: 'unknown', name: 'Coffee unknown', category_id: 'food', is_open_now: true },
  ].map((row) => ({ ...row, status: 'APPROVED', modality: 'ONLINE', active_drop_title: 'Drop', active_drop_expires_at: '2026-12-08T00:00:00Z' })) as Business[];
  const filtered = catalogDiscoveryRows(rows, { categoryId: 'food', search: 'Coffee' }, emptyNearbyState());
  const predicate = (input: CatalogBusiness[]) => openBusinesses(savedBusinesses(dropRows(input, true, now), new Set(rows.map((row) => row.id))), true, now);
  assert.deepEqual(predicate(filtered).map((row) => row.id), ['open']);
  assert.deepEqual(predicate(onlineBusinesses(rows, { categoryId: 'food', search: 'Coffee' })).map((row) => row.id), ['open']);
  assert.equal(openBusinesses(rows, false, null), rows);
  assert.deepEqual(openBusinesses(rows, true, null), []);
  const nearby = rows.map((row, index) => nearbyBusinessSchema.parse({
    ...row, slug: row.id, modality: 'PHYSICAL', lat: 0, lng: 0, distance_meters: index + 1,
  }));
  const state = { ...emptyNearbyState(), rows: nearby, radiusKm: 1 as const, userLocation: { lat: 0, lng: 0 } };
  assert.deepEqual(openBusinesses(catalogDiscoveryRows([], { categoryId: null, search: '' }, state), true, now).map((row) => row.id), ['open']);
  assert.deepEqual(mapFeatures(openBusinesses(nearbyMapRows(nearby), true, now)).features.map((row) => row.id), ['open']);
});

test('public clock boundaries render no server-time assertion; exact requested status colors are motion safe', () => {
  assert.equal(renderToStaticMarkup(React.createElement(BusinessHoursBadge, { business: { opening_hours } })), '');
  assert.match(renderToStaticMarkup(React.createElement(BusinessWeeklyHours, { business: { opening_hours } })), /Consultando horario/);
  const open = renderToStaticMarkup(React.createElement(HoursPill, { evaluation: evaluateBusinessHours(opening_hours, new Date(now)) }));
  assert.match(open, /bg-emerald-500\/15/);
  assert.match(open, /text-emerald-300/);
  assert.match(open, /border-emerald-500\/30/);
  assert.match(open, /motion-safe:animate-pulse/);
  assert.match(open, /Abierto/);
  const closed = renderToStaticMarkup(React.createElement(HoursPill, { evaluation: evaluateBusinessHours({ mon: [] }, new Date(now)) }));
  for (const value of ['bg-white/5', 'text-zinc-400', 'border-white/10', 'Cerrado']) assert.ok(closed.includes(value));
  assert.doesNotMatch(closed, /animate-pulse/);
  const weekly = renderToStaticMarkup(React.createElement(WeeklyHoursDisplay, { evaluation: evaluateBusinessHours(opening_hours, new Date(now)) }));
  assert.equal((weekly.match(/aria-current="date"/g) ?? []).length, 1);
  assert.match(weekly, /Lunes · Hoy/);
  assert.ok(weekly.indexOf('Lunes') < weekly.indexOf('Domingo'));
  assert.match(weekly, /9:00 a. m. – 11:00 a. m./);
});

test('shared clock targets exact minute and restores time after background events, with complete cleanup', () => {
  let time = now + 12345;
  const listeners = new Map<string, () => void>();
  let scheduled: (() => void) | undefined;
  let delay = 0;
  let cleared = 0;
  const host = {
    setTimeout(fn: () => void, ms: number) { scheduled = fn; delay = ms; return 1; },
    clearTimeout() { cleared++; },
    addEventListener(name: string, fn: () => void) { listeners.set(name, fn); },
    removeEventListener(name: string) { listeners.delete(name); },
  };
  const published: number[] = [];
  const stop = watchDropClock([], (value) => published.push(value), host as unknown as Window, host as unknown as Document, () => time);
  assert.equal(delay, 47655);
  time = now + 60000; scheduled!();
  time = now + 3600000;
  for (const name of ['focus', 'pageshow', 'visibilitychange']) listeners.get(name)!();
  assert.equal(published.at(-1), time);
  stop();
  const count = published.length;
  scheduled!();
  assert.equal(published.length, count);
  assert.equal(listeners.size, 0);
  assert.ok(cleared > 0);
});

test('injected native session keeps camera, requests, markers and selection stable on local toggle and minute transition', () => {
  const originals = Object.fromEntries(['window', 'document', 'ResizeObserver'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const originalNow = Date.now;
  let current = now;
  Date.now = () => current;
  class Element {
    dataset = {};
    style = {};
    className = '';
    attrs: Record<string, string> = {};
    ownerDocument = { createElement: () => new Element() };
    onclick?: (event: { stopPropagation(): void }) => void;
    setAttribute(key: string, value: string) { this.attrs[key] = value; }
    appendChild() {}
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
  let cameras = 0;
  let instances = 0;
  class Native {
    handlers = new Map<string, Set<() => void>>();
    data = mapFeatures([]);
    constructor() { native = this; instances++; }
    on(name: string, fn: () => void) { const set = this.handlers.get(name) ?? new Set(); set.add(fn); this.handlers.set(name, set); }
    off(name: string, fn: () => void) { this.handlers.get(name)?.delete(fn); }
    emit(name: string) { this.handlers.get(name)?.forEach((fn) => fn()); }
    getStyle() { return { layers: [] }; }
    addControl() {}
    addSource(id: string, source: { data: Native['data'] }) { if (id === 'discovery-businesses') this.data = source.data; }
    addLayer() {}
    removeLayer() {}
    removeSource() {}
    getSource(id: string) { return { setData: (data: Native['data']) => { if (id === 'discovery-businesses') this.data = data; } }; }
    isSourceLoaded() { return true; }
    getCenter() { return { lng: 0 }; }
    querySourceFeatures() { return this.data.features; }
    getBounds() { return { getWest: () => -1, getEast: () => 1, getSouth: () => -1, getNorth: () => 1 }; }
    project() { return { x: 50, y: 50 }; }
    flyTo() { cameras++; }
    easeTo() { cameras++; }
    stop() {}
    resize() {}
    remove() {}
  }
  const listeners = new Map<string, Set<() => void>>();
  let timer: (() => void) | undefined;
  const host = {
    matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    setTimeout(fn: () => void) { timer = fn; return 1; }, clearTimeout() {},
    addEventListener(name: string, fn: () => void) { const set = listeners.get(name) ?? new Set(); set.add(fn); listeners.set(name, set); },
    removeEventListener(name: string, fn: () => void) { listeners.get(name)?.delete(fn); },
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: host });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { ...host, createElement: () => new Element() } });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() {} } });
  const rows = [
    { id: 'open', name: 'Open', opening_hours, is_open_now: false },
    { id: 'closed', name: 'Closed', opening_hours: { mon: [] }, is_open_now: true },
  ].map((row) => ({ ...row, modality: 'PHYSICAL', lat: 0, lng: 0, logo_image: null })) as MapBusiness[];
  const states: ExplorerState[] = [];
  let selected: MapBusiness | null = null;
  let requests = 0;
  let session: ReturnType<typeof createMapExplorerSession> | undefined;
  try {
    session = createMapExplorerSession({ clientWidth: 100, clientHeight: 100 } as HTMLElement,
      { Map: Native, Marker, setWorkerUrl() {}, NavigationControl: class {}, AttributionControl: class {} } as unknown as typeof import('maplibre-gl'),
      { categoryId: null, search: '' }, {
        publish: (state) => { states.push(state); selected = retainedSelection(selected, state.rows); },
        select: (row) => { selected = row; }, failure: () => assert.fail('native map failed'),
        request: async () => { requests++; return rows; },
      }, { location: { lat: 0, lng: 0 }, radiusKm: 3, state: { rows, loading: false, error: null } });
    native.emit('load'); native.emit('render');
    const before = cameras;
    const pin = markers.find((marker) => marker.options.element.attrs['aria-label'] === 'Ver Open')!;
    assert.ok(pin);
    pin.options.element.onclick!({ stopPropagation() {} });
    session.setOpenOnly(true);
    assert.deepEqual(native.data.features.map((row) => row.id), ['open']);
    assert.equal(pin.removed, false);
    assert.equal((selected as MapBusiness | null)?.id, 'open');
    session.setSaved(new Set(['open']));
    assert.deepEqual(states.at(-1)?.rows.map((row) => row.id), ['open']);
    current = Date.parse('2026-12-07T16:00:00Z'); timer!();
    assert.equal(native.data.features.length, 0);
    assert.equal(selected, null);
    assert.equal(pin.removed, true);
    session.setOpenOnly(false);
    assert.deepEqual(native.data.features.map((row) => row.id), ['open']);
    assert.equal(instances, 1);
    assert.equal(cameras, before);
    assert.equal(requests, 0);
    session.dispose();
    assert.equal([...listeners.values()].every((set) => set.size === 0), true);
  } finally {
    session?.dispose();
    Date.now = originalNow;
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
    }
  }
});
