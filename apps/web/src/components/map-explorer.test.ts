import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { fetchMapBusinesses, mapBusinessSchema, mapQuery, normalizeMapBounds, type MapBusiness, type DiscoveryFilters } from '../lib/map-businesses';
import { approvedContact, createViewportController, filterCatalog, mapFeatures, onlineBusinesses, visibleMarkerTargets, reconcileMarkers, type ExplorerState } from './map-explorer';
import { createMapExplorerSession, safeMapImage } from './map-explorer-map';
import type { Business } from '../types/business';

const row: MapBusiness = { id: 'one', name: 'One', slug: 'one', tagline: null, logo_image: null, cover_image: null,
  modality: 'PHYSICAL', address: null, delivery_zones: [], category_id: 'category', category_name: 'Food', category_slug: 'food', lng: 0, lat: 0 };
const bounds = { minLng: -76, minLat: 5, maxLng: -75, maxLat: 7 };
const filters: DiscoveryFilters = { categoryId: null, search: '' };
const catalog = (overrides: Partial<Business> = {}): Business => ({ id: 'one', name: 'One', slug: 'one', tagline: 'Fresh',
  story: 'Artisan coffee', whatsapp: '+573001234567', category_id: 'category', logo_image: null, cover_image: null,
  views_count: 0, status: 'APPROVED', created_at: null, updated_at: null, category: { id: 'category', name: 'Food', slug: 'food' }, ...overrides });

test('production JSX keeps preview and rail inside the fixed map with disjoint overlay reservations', () => {
  // Static structural proof only; no browser layout, DOM or WebGL is simulated here.
  const source = ts.createSourceFile('MapExplorer.tsx', readFileSync(new URL('./MapExplorer.tsx', import.meta.url), 'utf8'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const regions = new Map<string, ts.JsxElement>();
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node)) {
      const marker = node.openingElement.attributes.properties.find((attribute) => ts.isJsxAttribute(attribute)
        && attribute.name.getText(source) === 'data-map-explorer');
      if (marker && ts.isJsxAttribute(marker) && marker.initializer && ts.isStringLiteral(marker.initializer)) {
        regions.set(marker.initializer.text, node);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const region = (name: string) => { const node = regions.get(name); assert.ok(node, `Missing ${name} region`); return node; };
  const classes = (node: ts.JsxElement) => node.openingElement.attributes.properties
    .find((attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === 'className')?.getText(source) ?? '';
  const viewport = region('viewport');
  assert.match(classes(viewport), /h-\[calc\(100vh-220px\)\] min-h-\[560px\]/);
  for (const name of ['preview', 'rail', 'status']) {
    const node = region(name);
    let ancestor: ts.Node | undefined = node.parent;
    while (ancestor && !ts.isJsxElement(ancestor)) ancestor = ancestor.parent;
    assert.equal(ancestor, viewport, `${name} must be inside the cinematic viewport, not a sibling`);
    assert.match(classes(node), /absolute/);
  }
  assert.match(classes(region('preview')), /bg-carbon\/95 backdrop-blur-md/);
  assert.match(classes(region('preview')), /bottom-\[196px\] sm:bottom-\[180px\]/);
  assert.match(classes(region('preview')), /overflow-y-auto/);
  assert.match(classes(region('rail')), /bottom-12 sm:bottom-8/);
  assert.match(classes(region('rail')), /h-\[132px\].*h-12/);
  assert.match(region('status').parent.getText(source), /!selected &&/);
  assert.match(region('preview').getText(source), /h-24 w-full object-cover sm:h-28/);
  assert.doesNotMatch(region('preview').getText(source), /opacity-15/);
  assert.match(region('preview').getText(source), />Ver historia<\/Link>/);
  assert.match(region('rail').getText(source), /w-44 shrink-0 sm:w-52/);
});

test('client map host has explicit full dimensions independent of library positioning and retains shared CSS', () => {
  const source = readFileSync(new URL('./MapExplorer.tsx', import.meta.url), 'utf8');
  const host = source.match(/<div ref=\{container\}[^>]+/);
  assert.ok(host);
  assert.match(host[0], /className="h-full w-full /);
  assert.doesNotMatch(host[0], /absolute|inset-0|maplibregl-canvas/);
  assert.match(source, /import 'maplibre-gl\/dist\/maplibre-gl.css'/);
  const layout = readFileSync(new URL('../app/layout.tsx', import.meta.url), 'utf8');
  assert.match(layout, /import 'maplibre-gl\/dist\/maplibre-gl.css'/, 'picker keeps global library styling');
});

test('spatial client encodes exact query, public envelope and cancellation', async () => {
  const signal = new AbortController().signal;
  const result = await fetchMapBusinesses(bounds, { categoryId: 'a/b', search: ' café & tea ' }, signal, async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.pathname, '/api/v1/businesses/map');
    assert.deepEqual(Object.fromEntries(url.searchParams), { minLng: '-76', minLat: '5', maxLng: '-75', maxLat: '7', categoryId: 'a/b', search: 'café & tea' });
    assert.equal(init?.signal, signal);
    assert.equal(init?.credentials, 'omit');
    return Response.json({ success: true, data: [row] });
  });
  assert.deepEqual(result, [row]);
  assert.equal(new URLSearchParams(mapQuery(bounds, filters)).has('search'), false);
});

test('boundary rejects malformed, error and invalid coordinate responses; empty is valid', async () => {
  for (const body of [null, {}, { success: false, data: [] }, { success: true, data: null },
    { success: true, data: [{ ...row, logo_image: undefined }] }, { success: true, data: [{ ...row, lat: 91 }] }]) {
    await assert.rejects(fetchMapBusinesses(bounds, filters, new AbortController().signal, async () => Response.json(body)));
  }
  await assert.rejects(fetchMapBusinesses(bounds, filters, new AbortController().signal, async () => Response.json({}, { status: 500 })), /500/);
  await assert.rejects(fetchMapBusinesses(bounds, filters, new AbortController().signal, async () => new Response('invalid json')));
  assert.deepEqual(await fetchMapBusinesses(bounds, filters, new AbortController().signal, async () => Response.json({ success: true, data: [] })), []);
  assert.equal(mapBusinessSchema.safeParse({ ...row, lng: Infinity }).success, false);
});

test('bounds clamp latitude, split antimeridian/world copies and deduplicate stable IDs', async () => {
  assert.deepEqual(normalizeMapBounds({ minLng: 170, maxLng: 190, minLat: -100, maxLat: 100 }), [
    { minLng: 170, maxLng: 180, minLat: -90, maxLat: 90 }, { minLng: -180, maxLng: -170, minLat: -90, maxLat: 90 },
  ]);
  assert.deepEqual(normalizeMapBounds({ ...bounds, minLng: -540, maxLng: 540 }), [{ ...bounds, minLng: -180, maxLng: 180 }]);
  assert.throws(() => normalizeMapBounds({ ...bounds, minLat: NaN }));
  let calls = 0;
  const rows = await fetchMapBusinesses({ ...bounds, minLng: 170, maxLng: -170 }, filters, new AbortController().signal,
    async () => { calls++; return Response.json({ success: true, data: [row] }); });
  assert.equal(calls, 2);
  assert.equal(rows.length, 1);
});

test('features retain zero and distinct colocated IDs, never ONLINE or invalid points', () => {
  const features = mapFeatures([row, { ...row, id: 'two' }, { ...row, id: 'online', modality: 'ONLINE' }, { ...row, id: 'bad', lat: NaN }]);
  assert.deepEqual(features.features.map((feature) => feature.id), ['one', 'two']);
  assert.deepEqual(features.features[0].geometry.coordinates, [0, 0]);
});

test('shared catalog filters include story/category and ONLINE rail is approved and viewport independent', () => {
  const data = [catalog(), catalog({ id: 'digital', modality: 'ONLINE' }), catalog({ id: 'pending', modality: 'ONLINE', status: 'PENDING' })];
  for (const search of ['one', 'fresh', 'food', 'coffee']) assert.equal(filterCatalog(data, { ...filters, search }).length, 3);
  assert.deepEqual(onlineBusinesses(data, { categoryId: 'category', search: 'COFFEE' }).map((item) => item.id), ['digital']);
  assert.equal(onlineBusinesses(data, { categoryId: 'other', search: '' }).length, 0);
  assert.equal(approvedContact('one', data), '573001234567');
  assert.equal(approvedContact('missing', data), null);
  assert.equal(approvedContact('one', [catalog({ status: 'PENDING' })]), null);
  assert.equal(approvedContact('one', [catalog({ whatsapp: 'javascript:alert(1)' })]), null);
});

test('controller debounces, invalidates immediately on filters, guards late success/error and disposal/remount', async () => {
  let tick: (() => void) | undefined;
  let delay = 0;
  const clock = { set(callback: () => void, ms: number) { tick = callback; delay = ms; return 1 as unknown as ReturnType<typeof setTimeout>; }, clear() { tick = undefined; } };
  const pending: { signal: AbortSignal; resolve(rows: MapBusiness[]): void; reject(error: Error): void; search: string }[] = [];
  const states: ExplorerState[] = [];
  const request = (_bounds: typeof bounds, next: typeof filters, signal: AbortSignal) => new Promise<MapBusiness[]>((resolve, reject) => pending.push({ signal, resolve, reject, search: next.search }));
  const controller = createViewportController((state) => states.push(state), request, clock);
  controller.schedule(bounds, filters);
  assert.equal(delay, 350);
  controller.schedule(bounds, { ...filters, search: 'first' });
  tick?.();
  assert.equal(pending.length, 1);
  assert.equal(pending[0].search, 'first');
  controller.schedule(bounds, { ...filters, search: 'second' });
  assert.equal(pending[0].signal.aborted, true);
  pending[0].resolve([row]);
  await Promise.resolve();
  assert.equal(states.at(-1)?.loading, true);
  tick?.();
  controller.schedule(bounds, filters);
  pending[1].reject(new Error('stale failure'));
  await Promise.resolve();
  assert.equal(states.at(-1)?.error, null);
  tick?.();
  pending[2].resolve([{ ...row, id: 'latest' }]);
  await Promise.resolve();
  assert.equal(states.at(-1)?.rows[0].id, 'latest');
  controller.schedule(bounds, filters);
  tick?.();
  controller.dispose();
  const count = states.length;
  pending[3].resolve([row]);
  await Promise.resolve();
  controller.schedule(bounds, filters);
  assert.equal(states.length, count);
  assert.equal(pending[3].signal.aborted, true);
  const remount = createViewportController((state) => states.push(state), request, clock);
  remount.schedule(bounds, filters);
  tick?.();
  pending[4].reject(new Error('current failure'));
  await Promise.resolve();
  assert.equal(states.at(-1)?.error, 'current failure');
  assert.equal(states.at(-1)?.loading, false);
  remount.schedule(bounds, filters);
  remount.dispose();
  assert.equal(tick, undefined);
});

test('default scheduler preserves host timer receivers through reschedule, cancel and StrictMode cleanup/remount', async () => {
  const originals = Object.fromEntries(['setTimeout', 'clearTimeout'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)!]));
  type Timer = ReturnType<typeof setTimeout>;
  const pending = new Map<Timer, { callback(): void; delay: number }>();
  const cleared: Timer[] = [];
  let nextId = 0;
  const checkReceiver = (receiver: unknown) => {
    if (receiver !== undefined && receiver !== globalThis) throw new TypeError('Illegal invocation');
  };
  Object.defineProperty(globalThis, 'setTimeout', { configurable: true, value: function (this: unknown, callback: () => void, delay: number) {
    checkReceiver(this);
    const id = ++nextId as unknown as Timer;
    pending.set(id, { callback, delay });
    return id;
  } });
  Object.defineProperty(globalThis, 'clearTimeout', { configurable: true, value: function (this: unknown, id: Timer) {
    checkReceiver(this);
    cleared.push(id);
    pending.delete(id);
  } });
  try {
    // Fresh evaluation captures the host spies even if the scheduler stores a bare timer function.
    const source = readFileSync(new URL('./map-explorer.ts', import.meta.url), 'utf8');
    const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    const fresh = {} as typeof import('./map-explorer');
    new Function('require', 'exports', compiled.outputText)(createRequire(import.meta.url), fresh);
    const { createViewportController: create } = fresh;
    const states: ExplorerState[] = [];
    let requests = 0;
    const request = async () => { requests++; return [row]; };
    for (let mount = 0; mount < 2; mount++) {
      const controller = create((state) => states.push(state), request);
      controller.schedule(bounds, filters);
      const first = [...pending.keys()][0];
      assert.equal(pending.get(first)?.delay, 350);
      controller.schedule(bounds, { ...filters, search: 'latest' });
      assert.equal(pending.has(first), false);
      assert.equal(pending.size, 1);
      controller.cancel();
      controller.cancel();
      assert.equal(pending.size, 0);
      controller.schedule(bounds, filters, 0);
      const [id, timer] = [...pending.entries()][0];
      assert.equal(timer.delay, 0);
      pending.delete(id);
      timer.callback();
      await Promise.resolve();
      assert.equal(requests, mount + 1);
      assert.deepEqual(states.at(-1), { rows: [row], loading: false, error: null });
      controller.schedule(bounds, filters);
      controller.dispose();
      controller.dispose();
      assert.equal(pending.size, 0);
      const publications = states.length;
      controller.schedule(bounds, filters);
      assert.equal(states.length, publications);
      assert.equal(pending.size, 0);
    }
    assert.equal(cleared.length, 6);
  } finally {
    for (const [key, descriptor] of Object.entries(originals)) Object.defineProperty(globalThis, key, descriptor);
  }
});

test('native feature seam deduplicates tiles, excludes clustered/raw/ONLINE rows, reconciles removals', () => {
  const point = (properties: Record<string, unknown>) => ({ geometry: { type: 'Point', coordinates: [0, 0] }, properties });
  const targets = visibleMarkerTargets([point({ id: 'one' }), point({ id: 'one' }), point({ id: 'two' }),
    point({ id: 'online' }), point({ id: 'unknown' }), point({ cluster_id: 1, point_count: 5 }),
    point({ id: 'one', point_count: 5 })], [row, { ...row, id: 'two' }, { ...row, id: 'online', modality: 'ONLINE' }]);
  assert.deepEqual(targets.map((target) => target.key), ['business:one', 'business:two', 'cluster:1']);
  const removed: string[] = [];
  const markers = new Map<string, { remove(): void }>();
  let created = 0;
  const create = (target: { key: string }) => { created++; return { remove: () => { removed.push(target.key); } }; };
  reconcileMarkers(markers, targets, create, () => {});
  reconcileMarkers(markers, targets.slice(1), create, () => {});
  assert.equal(created, 3);
  assert.deepEqual(removed, ['business:one']);
  reconcileMarkers(markers, [], create, () => {});
  assert.equal(markers.size, 0);
  assert.equal(safeMapImage('javascript:alert(1)'), null);
  assert.equal(safeMapImage('https://example.com/logo.png'), 'https://example.com/logo.png');
});

test('browser adapter uses native clustering, unclustered DOM selection, source sync and repeated disposal', async () => {
  const originals = Object.fromEntries(['window', 'document', 'ResizeObserver'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const elements: FakeElement[] = [];
  class FakeElement {
    dataset: Record<string, string> = {};
    ownerDocument = { createElement: () => new FakeElement() };
    children: FakeElement[] = [];
    style: Record<string, string> = {};
    attrs: Record<string, string> = {};
    textContent = '';
    onclick?: (event: { stopPropagation(): void }) => void;
    setAttribute(key: string, value: string) { this.attrs[key] = value; }
    appendChild(child: FakeElement) { this.children.push(child); }
    querySelector(query: string) { return this.children.find((child) => (query === '[data-avatar]' ? 'avatar' : 'dropHalo') in child.dataset) ?? null; }
    replaceChildren() {}
    remove() {}
  }
  let disconnected = 0;
  let removed = 0;
  let markerRemovals = 0;
  let native: FakeMap;
  const sources: Record<string, unknown>[] = [];
  const layers: Record<string, unknown>[] = [];
  const camera: Record<string, unknown>[] = [];
  let expansion: Promise<number> = Promise.resolve(15);
  let data = mapFeatures([]);
  let features: ReturnType<typeof mapFeatures>['features'] | { geometry: { type: string; coordinates: number[] }; properties: Record<string, unknown> }[] = [];
  class FakeMap {
    handlers = new Map<string, Set<() => void>>();
    constructor() { native = this; }
    on(name: string, handler: () => void) { const set = this.handlers.get(name) ?? new Set(); set.add(handler); this.handlers.set(name, set); }
    off(name: string, handler: () => void) { this.handlers.get(name)?.delete(handler); }
    emit(name: string) { for (const handler of this.handlers.get(name) ?? []) handler(); }
    addControl() {}
    getStyle() { return { layers: [] }; }
    addSource(_id: string, source: Record<string, unknown>) { sources.push(source); }
    addLayer(layer: Record<string, unknown>) { layers.push(layer); }
    getSource() { return sources.length ? { setData(value: typeof data) { data = value; }, getClusterExpansionZoom: () => expansion } : undefined; }
    getBounds() { return { getWest: () => -76, getEast: () => -75, getSouth: () => 5, getNorth: () => 7 }; }
    getCenter() { return { lng: 0 }; }
    project() { return { x: 50, y: 50 }; }
    isSourceLoaded() { return true; }
    querySourceFeatures() { return features; }
    easeTo(value: Record<string, unknown>) { camera.push(value); }
    resize() {}
    remove() { removed++; }
  }
  class FakeMarker {
    element: FakeElement;
    constructor({ element }: { element: FakeElement }) { this.element = element; }
    setLngLat() { return this; }
    setOffset() { return this; }
    addTo() { return this; }
    getElement() { return this.element; }
    remove() { markerRemovals++; }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    matchMedia: () => ({ matches: true }), requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
  } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    addEventListener() {}, removeEventListener() {},
    createElement() { const element = new FakeElement(); elements.push(element); return element; },
  } });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class { observe() {} disconnect() { disconnected++; } } });
  try {
    const library = { setWorkerUrl() {}, Map: FakeMap, Marker: FakeMarker, NavigationControl: class {}, AttributionControl: class {} } as unknown as typeof import('maplibre-gl');
    let selected: MapBusiness | null = null;
    let requests = 0;
    const states: ExplorerState[] = [];
    const create = () => createMapExplorerSession({ clientWidth: 100, clientHeight: 100 } as HTMLElement, library, filters, {
      publish: (state) => states.push(state), select: (value) => { selected = value; }, failure: () => assert.fail('unexpected map failure'),
      request: async () => { requests++; return [row, { ...row, id: 'two' }]; },
    });
    const session = create();
    native!.emit('render'); native!.emit('sourcedata');
    assert.equal(sources.length, 0); assert.equal(layers.length, 0);
    assert.equal(elements.length, 0); assert.equal(requests, 0);
    native!.emit('load');
    assert.equal(states.at(-1)?.loading, true);
    assert.equal(requests, 0, 'viewport requests wait for the scheduled task after style-ready source installation');
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(requests, 1);
    assert.equal(sources[0].cluster, true);
    assert.equal(layers.length, 1);
    assert.equal(layers[0].type, 'circle');
    assert.deepEqual(data.features.map((feature) => feature.id), ['one', 'two']);
    features = [data.features[0], data.features[0], { geometry: { type: 'Point', coordinates: [0, 0] }, properties: { cluster_id: 7, point_count: 3 } }];
    native!.emit('sourcedata');
    assert.equal(elements.length, 2);
    assert.equal(elements[0].style.width, '40px');
    assert.equal(elements[0].attrs['aria-label'], 'Ver One');
    assert.equal(elements[1].textContent, '3');
    assert.equal(elements[1].attrs['aria-label'], 'Ampliar grupo de 3 emprendimientos');
    assert.equal(elements[1].style.color, '#08111b');
    elements[0].onclick?.({ stopPropagation() {} });
    assert.equal((selected as MapBusiness | null)?.id, 'one');
    elements[1].onclick?.({ stopPropagation() {} });
    await Promise.resolve();
    assert.equal(camera[0].zoom, 15);
    assert.equal(camera[0].duration, 0);
    native!.emit('render');
    assert.equal(elements.length, 2);
    const retained = elements[1];
    features = [data.features[0], { geometry: { type: 'Point', coordinates: [1, 2] },
      properties: { cluster_id: 7, point_count: 12 } }];
    native!.emit('sourcedata');
    assert.equal(elements.length, 2);
    assert.equal(elements[1], retained);
    assert.equal(retained.textContent, '12');
    assert.equal(retained.attrs['aria-label'], 'Ampliar grupo de 12 emprendimientos');
    retained.onclick?.({ stopPropagation() {} });
    await Promise.resolve();
    assert.deepEqual(camera[1].center, [1, 2]);
    assert.equal(camera[1].zoom, 15);
    let finishExpansion: (zoom: number) => void = () => {};
    expansion = new Promise((resolve) => { finishExpansion = resolve; });
    elements[1].onclick?.({ stopPropagation() {} });
    session.setFilters({ categoryId: 'different', search: 'new' });
    finishExpansion(18);
    await Promise.resolve();
    assert.equal(camera.length, 2);
    assert.equal(states.at(-1)?.loading, true);
    assert.equal(data.features.length, 0);
    assert.equal(markerRemovals, 2);
    session.dispose();
    session.dispose();
    assert.equal(removed, 1);
    assert.equal(disconnected, 1);
    assert.equal(Array.from(native!.handlers.values()).every((set) => set.size === 0), true);
    const remount = create();
    remount.dispose();
    assert.equal(removed, 2);
    assert.equal(disconnected, 2);
  } finally {
    for (const [key, descriptor] of Object.entries(originals)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
