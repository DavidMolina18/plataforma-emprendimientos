import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { mountSizedMap, type MapIssue } from './map-lifecycle';
import { bindLocationMap, EMPTY_LOCATION } from './location-picker';
import { createMapExplorerSession } from './map-explorer-map';
import { MAP_STYLE } from './map-style';

function harness() {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver');
  const windowHandlers = new Set<() => void>();
  const observers: { callback: () => void; disconnected: boolean }[] = [];
  let native: FakeMap;
  let constructors = 0;
  let thrown: Error | undefined;
  class GPUInitializationError extends Error {}
  class FakeMap {
    handlers = new Map<string, Set<() => void>>();
    removed = 0;
    resized = 0;
    layers: unknown[] = [];
    constructor(public options: Record<string, unknown>) { constructors++; if (thrown) throw thrown; native = this; }
    on(name: string, handler: () => void) {
      const set = this.handlers.get(name) ?? new Set(); set.add(handler); this.handlers.set(name, set);
    }
    off(name: string, handler: () => void) { this.handlers.get(name)?.delete(handler); }
    emit(name: string) { for (const handler of this.handlers.get(name) ?? []) handler(); }
    resize() { this.resized++; }
    remove() { this.removed++; }
    addControl() {}
    addSource() {}
    addLayer(layer: unknown) { this.layers.push(layer); }
    getBounds() { return { getWest: () => -76, getEast: () => -75, getSouth: () => 5, getNorth: () => 7 }; }
    getSource() { return { setData() {} }; }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    addEventListener(_name: string, callback: () => void) { windowHandlers.add(callback); },
    removeEventListener(_name: string, callback: () => void) { windowHandlers.delete(callback); },
    matchMedia: () => ({ matches: true }),
  } });
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: class {
    entry: typeof observers[number];
    constructor(callback: () => void) { this.entry = { callback, disconnected: false }; observers.push(this.entry); }
    observe() {}
    disconnect() { this.entry.disconnected = true; }
  } });
  const dimensions = { clientWidth: 0, clientHeight: 0 };
  return {
    container: dimensions as HTMLElement, dimensions, windowHandlers, observers, GPUInitializationError,
    library: { Map: FakeMap, GPUInitializationError, NavigationControl: class {}, AttributionControl: class {} } as unknown as typeof import('maplibre-gl'),
    get native() { return native!; }, get constructors() { return constructors; },
    throwOnConstruction(error: Error) { thrown = error; },
    resize() { for (const observer of observers) if (!observer.disconnected) observer.callback(); },
    restore() {
      if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow); else Reflect.deleteProperty(globalThis, 'window');
      if (originalObserver) Object.defineProperty(globalThis, 'ResizeObserver', originalObserver); else Reflect.deleteProperty(globalThis, 'ResizeObserver');
    },
  };
}

test('shared mount waits for BOTH dimensions, resizes on load and cleans pending/mounted lifetimes once', () => {
  const h = harness();
  try {
    let setup = 0;
    let cleanup = 0;
    const dispose = mountSizedMap(h.container, h.library, { style: { version: 8, sources: {}, layers: [] } },
      () => { setup++; return () => { cleanup++; }; }, () => {});
    assert.equal(h.constructors, 0);
    h.dimensions.clientWidth = 100; h.resize();
    assert.equal(h.constructors, 0);
    h.dimensions.clientHeight = 100; h.resize();
    assert.equal(h.constructors, 1);
    assert.equal(setup, 1);
    const map = h.native;
    map.emit('load'); assert.equal(map.resized, 1);
    h.resize(); assert.equal(map.resized, 2);
    dispose(); dispose();
    assert.equal(cleanup, 1); assert.equal(map.removed, 1);
    assert.equal(h.windowHandlers.size, 0);
    assert.equal(h.observers.every((entry) => entry.disconnected), true);
    assert.equal([...map.handlers.values()].every((set) => set.size === 0), true);
    h.dimensions.clientWidth = 0;
    const cancel = mountSizedMap(h.container, h.library, {}, () => { throw new Error('must not mount'); }, () => {});
    cancel(); h.dimensions.clientWidth = 100; h.resize();
    assert.equal(h.constructors, 1);
  } finally { h.restore(); }
});

test('only a constructor GPUInitializationError is WebGL fallback; generic setup failures are operational', () => {
  for (const kind of ['webgl', 'constructor', 'setup'] as const) {
    const h = harness();
    try {
      h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
      const issues: MapIssue[] = [];
      if (kind !== 'setup') h.throwOnConstruction(kind === 'webgl' ? new h.GPUInitializationError() : new Error('bad style'));
      const dispose = mountSizedMap(h.container, h.library, {}, () => { throw new Error('setup failed'); }, (issue) => issues.push(issue));
      assert.deepEqual(issues, [kind === 'webgl' ? 'webgl' : 'operational']);
      h.resize(); assert.equal(h.constructors, 1);
      if (kind === 'setup') assert.equal(h.native.removed, 1);
      dispose(); dispose();
      if (kind === 'setup') assert.equal(h.native.removed, 1);
    } finally { h.restore(); }
  }
});

test('explorer retains its map on resource errors before/after load, has no fatal timer, and can recover', async (t) => {
  const h = harness();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    let failures = 0;
    let requests = 0;
    const issues: MapIssue[] = [];
    const session = createMapExplorerSession(h.container, h.library, { categoryId: null, search: '' }, {
      failure: () => { failures++; }, status: (issue) => issues.push(issue), publish() {}, select() {},
      request: async () => { requests++; return []; },
    });
    t.mock.timers.tick(60000); assert.equal(failures, 0); assert.equal(h.constructors, 0);
    h.dimensions.clientWidth = h.dimensions.clientHeight = 100; h.resize();
    const map = h.native;
    map.emit('error'); assert.equal(issues.at(-1), 'resource');
    t.mock.timers.tick(60000); assert.equal(failures, 0); assert.equal(map.removed, 0);
    assert.equal(map.options.style, MAP_STYLE);
    map.emit('load'); assert.equal(map.resized, 1); assert.equal(map.layers.length, 1);
    t.mock.timers.tick(1); await Promise.resolve();
    assert.equal(requests, 1);
    map.emit('error'); map.emit('error');
    assert.equal(map.removed, 0); assert.equal(failures, 0);
    map.emit('idle'); assert.equal(issues.at(-1), null);
    session.setFilters({ categoryId: null, search: 'coffee' });
    t.mock.timers.tick(351); await Promise.resolve(); assert.equal(requests, 2);
    session.dispose(); session.dispose(); assert.equal(map.removed, 1);
    const remount = createMapExplorerSession(h.container, h.library, { categoryId: null, search: '' },
      { failure() { assert.fail('unexpected fallback'); }, publish() {}, select() {} });
    remount.dispose(); assert.equal(h.native.removed, 1);
  } finally { t.mock.timers.reset(); h.restore(); }
});

test('picker binding retains controlled values after resource errors and does not double-remove shared map', () => {
  const h = harness();
  try {
    h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
    const issues: MapIssue[] = [];
    const values: unknown[] = [];
    const dispose = mountSizedMap(h.container, h.library, {}, (map) => {
      const binding = bindLocationMap(map, () => { throw new Error('no marker for empty value'); },
        EMPTY_LOCATION, (value) => values.push(value), () => true, false);
      return () => binding.dispose();
    }, (issue) => issues.push(issue));
    const map = h.native;
    map.emit('error'); map.emit('load'); map.emit('error');
    assert.equal(map.removed, 0); assert.equal(map.resized, 1);
    assert.equal(values.length, 0);
    assert.equal(issues.includes('webgl'), false);
    map.emit('idle'); assert.equal(issues.at(-1), null);
    dispose(); dispose(); assert.equal(map.removed, 1);
  } finally { h.restore(); }
});

test('both production components use shared dimension/load lifecycle and separate import operational errors', () => {
  const picker = readFileSync(new URL('./LocationPicker.tsx', import.meta.url), 'utf8');
  const explorer = readFileSync(new URL('./MapExplorer.tsx', import.meta.url), 'utf8');
  const adapter = readFileSync(new URL('./map-explorer-map.ts', import.meta.url), 'utf8');
  assert.match(picker, /mountSizedMap\(container\.current/);
  assert.match(adapter, /mountSizedMap\(container/);
  assert.match(picker, /setMapError\('operational'\)/);
  assert.match(explorer, /setMapIssue\('operational'\)/);
  assert.doesNotMatch(adapter, /loadTimeout|setTimeout|onError/);
  assert.doesNotMatch(explorer, /\.catch\(fail\)/);
});
