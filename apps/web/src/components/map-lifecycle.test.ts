import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { mountSizedMap, type MapIssue } from './map-lifecycle';
import { bindLocationMap, EMPTY_LOCATION } from './location-picker';
import { createMapExplorerSession } from './map-explorer-map';
import { MAP_STYLE } from './map-style';

function harness() {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalObserver = Object.getOwnPropertyDescriptor(globalThis, 'ResizeObserver');
  const windowHandlers = new Set<() => void>();
  const observers: { callback: () => void; disconnected: boolean }[] = [];
  let native: FakeMap;
  let constructors = 0;
  let thrown: Error | undefined;
  let configurationError: Error | undefined;
  const startup: string[] = [];
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  let constructed: (() => void) | undefined;
  class GPUInitializationError extends Error {}
  class FakeMap {
    handlers = new Map<string, Set<() => void>>();
    removed = 0;
    resized = 0;
    sizes: number[][] = [];
    layers: unknown[] = [];
    style: { layers?: { id: string }[] } | undefined = { layers: [] };
    visibility: [string, string, string][] = [];
    operations: string[] = [];
    constructor(public options: Record<string, unknown>) {
      assert.equal(startup.at(-1), '/maplibre-gl-csp-worker.js');
      startup.push('Map');
      constructors++;
      if (thrown) throw thrown;
      native = this;
      constructed?.();
    }
    on(name: string, handler: () => void) {
      const set = this.handlers.get(name) ?? new Set(); set.add(handler); this.handlers.set(name, set);
    }
    off(name: string, handler: () => void) { this.handlers.get(name)?.delete(handler); }
    emit(name: string) { for (const handler of this.handlers.get(name) ?? []) handler(); }
    resize() {
      this.resized++;
      this.sizes.push([dimensions.clientWidth, dimensions.clientHeight]);
    }
    remove() { this.removed++; }
    getStyle() { this.operations.push('style'); return this.style; }
    setLayoutProperty(id: string, property: string, value: string) {
      this.operations.push(`hide:${id}`);
      this.visibility.push([id, property, value]);
    }
    addControl() {}
    addSource() { this.operations.push('source'); }
    addLayer(layer: { id: string }) {
      this.operations.push(`layer:${layer.id}`);
      this.layers.push(layer);
      this.style?.layers?.push({ id: layer.id });
    }
    getBounds() { return { getWest: () => -76, getEast: () => -75, getSouth: () => 5, getNorth: () => 7 }; }
    getSource() { return { setData() {} }; }
    isSourceLoaded() { return true; }
    getCenter() { return { lng: -75 }; }
    querySourceFeatures() { return []; }
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    addEventListener(_name: string, callback: () => void) { windowHandlers.add(callback); },
    removeEventListener(_name: string, callback: () => void) { windowHandlers.delete(callback); },
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame(callback: FrameRequestCallback) { const id = nextFrame++; frames.set(id, callback); return id; },
    cancelAnimationFrame(id: number) { frames.delete(id); },
    setTimeout, clearTimeout,
  } });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    addEventListener() {}, removeEventListener() {}, visibilityState: 'visible',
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
    startup, frames,
    afterConstruction(callback: () => void) { constructed = callback; },
    flushFrame() {
      const pending = [...frames.entries()];
      for (const [id, callback] of pending) { frames.delete(id); callback(0); }
    },
    library: {
      setWorkerUrl(url: string) { startup.push(url); if (configurationError) throw configurationError; },
      Map: FakeMap, GPUInitializationError, NavigationControl: class {}, AttributionControl: class {},
    } as unknown as typeof import('maplibre-gl'),
    get native() { return native!; }, get constructors() { return constructors; },
    throwOnConstruction(error: Error) { thrown = error; },
    throwOnConfiguration(error: Error) { configurationError = error; },
    resize() { for (const observer of observers) if (!observer.disconnected) observer.callback(); },
    restore() {
      if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow); else Reflect.deleteProperty(globalThis, 'window');
      if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument); else Reflect.deleteProperty(globalThis, 'document');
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
    assert.deepEqual(h.startup, []);
    h.dimensions.clientWidth = 100; h.resize();
    assert.equal(h.constructors, 0);
    h.dimensions.clientHeight = 100; h.resize();
    assert.equal(h.constructors, 1);
    assert.deepEqual(h.startup, ['/maplibre-gl-csp-worker.js', 'Map']);
    assert.equal(setup, 1);
    const map = h.native;
    map.emit('load'); assert.equal(map.resized, 0);
    assert.equal(h.frames.size, 1);
    h.flushFrame(); assert.equal(map.resized, 1);
    h.resize(); assert.equal(map.resized, 1);
    h.flushFrame(); assert.equal(map.resized, 2);
    dispose(); dispose();
    assert.equal(cleanup, 1); assert.equal(map.removed, 1);
    assert.equal(h.windowHandlers.size, 0);
    assert.equal(h.observers.every((entry) => entry.disconnected), true);
    assert.equal([...map.handlers.values()].every((set) => set.size === 0), true);
    h.dimensions.clientWidth = 0;
    const cancel = mountSizedMap(h.container, h.library, {}, () => { throw new Error('must not mount'); }, () => {});
    cancel(); h.dimensions.clientWidth = 100; h.resize();
    assert.equal(h.constructors, 1);
    assert.deepEqual(h.startup, ['/maplibre-gl-csp-worker.js', 'Map']);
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

test('post-construction frame rechecks layout and coalesces a 300-to-560 transition without a resize loop', () => {
  const h = harness();
  try {
    h.dimensions.clientWidth = 800; h.dimensions.clientHeight = 560;
    // Model library class insertion collapsing an auto-height host after the mounting guard.
    h.afterConstruction(() => { h.dimensions.clientHeight = 0; });
    const dispose = mountSizedMap(h.container, h.library, {}, () => () => {}, () => {});
    assert.equal(h.constructors, 1);
    assert.equal(h.frames.size, 1);
    h.flushFrame();
    assert.equal(h.native.resized, 0, 'never resize a newly hidden/collapsed host');
    assert.equal(h.frames.size, 0, 'no animation-frame polling');
    h.dimensions.clientHeight = 300;
    h.resize(); h.flushFrame();
    assert.deepEqual(h.native.sizes, [[800, 300]]);
    h.dimensions.clientHeight = 560;
    h.resize(); h.resize();
    h.native.emit('load');
    for (const handler of h.windowHandlers) handler();
    assert.equal(h.frames.size, 1, 'load, observer and window share one pending frame');
    assert.equal(h.native.resized, 1);
    h.flushFrame();
    assert.deepEqual(h.native.sizes, [[800, 300], [800, 560]]);
    assert.equal(h.frames.size, 0);
    assert.equal(h.observers.length, 1);
    h.flushFrame(); assert.equal(h.native.resized, 2);
    dispose();
  } finally { h.restore(); }
});

test('construction frame reads the final layout without needing a second observer notification', () => {
  const h = harness();
  try {
    h.dimensions.clientWidth = 800; h.dimensions.clientHeight = 300;
    h.afterConstruction(() => { h.dimensions.clientHeight = 560; });
    const dispose = mountSizedMap(h.container, h.library, {}, () => () => {}, () => {});
    assert.equal(h.native.resized, 0);
    h.flushFrame();
    assert.deepEqual(h.native.sizes, [[800, 560]]);
    assert.equal(h.frames.size, 0);
    dispose();
  } finally { h.restore(); }
});

test('pending frames are canceled on disposal and setup failure, with clean remount scheduling', () => {
  const h = harness();
  try {
    h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
    const mount = () => mountSizedMap(h.container, h.library, {}, () => () => {}, () => {});
    const dispose = mount();
    const first = h.native;
    assert.equal(h.frames.size, 1);
    dispose(); dispose();
    assert.equal(h.frames.size, 0);
    h.flushFrame(); assert.equal(first.resized, 0); assert.equal(first.removed, 1);
    const issues: MapIssue[] = [];
    const failed = mountSizedMap(h.container, h.library, {}, () => {
      h.native.emit('load'); // Queue work during setup, then fail before setup returns.
      assert.equal(h.frames.size, 1);
      throw new Error('setup failure');
    }, (issue) => issues.push(issue));
    const broken = h.native;
    assert.deepEqual(issues, [null, 'operational']);
    assert.equal(h.frames.size, 0);
    failed(); h.flushFrame();
    assert.equal(broken.resized, 0); assert.equal(broken.removed, 1);
    const remount = mount();
    assert.equal(h.frames.size, 1);
    h.flushFrame(); assert.equal(h.native.resized, 1);
    remount();
    assert.equal(h.frames.size, 0);
  } finally { h.restore(); }
});

test('baseline POI scan tolerates absent style/layers, empty layers and no matches', () => {
  for (const style of [undefined, {}, { layers: [] }, { layers: [{ id: 'road-label' }, { id: 'neighborhood' }] }]) {
    const h = harness();
    try {
      h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
      const dispose = mountSizedMap(h.container, h.library, {}, () => () => {}, () => {});
      h.native.style = style;
      assert.deepEqual(h.native.operations, [], 'style is not inspected before load');
      h.native.emit('load');
      assert.deepEqual(h.native.visibility, []);
      dispose();
      h.native.emit('load');
      assert.deepEqual(h.native.operations, ['style'], 'load listener is removed on disposal');
    } finally { h.restore(); }
  }
});

test('explorer and picker hide only baseline POI IDs before application installation', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    for (const kind of ['explorer', 'picker'] as const) {
      const h = harness();
      try {
        h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
        const dispose = kind === 'explorer'
          ? createMapExplorerSession(h.container, h.library, { categoryId: null, search: '' },
            { publish() {}, select() {}, failure() { assert.fail('unexpected fallback'); }, request: async () => [] }).dispose
          : mountSizedMap(h.container, h.library, { style: MAP_STYLE }, (map) => {
            const binding = bindLocationMap(map, () => { throw new Error('empty location'); },
              EMPTY_LOCATION, () => {}, () => true, false);
            return () => binding.dispose();
          }, () => {});
        const map = h.native;
        const baseline = ['POI-label', 'landmark-pOi-icon', 'road-label', 'neighborhood', 'platform-businesses'];
        map.style = { layers: baseline.map((id) => ({ id })) };
        // Model a platform layer added after the shared baseline callback in either adapter.
        const applicationLoad = () => map.addLayer({ id: 'platform-poi-pin' });
        map.on('load', applicationLoad);
        assert.equal(map.operations.length, 0);
        assert.equal(map.layers.length, 0);
        map.emit('load');
        assert.deepEqual(map.visibility, [
          ['POI-label', 'visibility', 'none'], ['landmark-pOi-icon', 'visibility', 'none'],
        ]);
        assert.deepEqual(map.operations.slice(0, 3), ['style', 'hide:POI-label', 'hide:landmark-pOi-icon']);
        if (kind === 'explorer') {
          assert.equal(map.operations[3], 'source', 'baseline hiding precedes actual Explorer source installation');
          assert.ok(map.operations.includes('layer:discovery-clusters'));
        }
        assert.deepEqual(map.style.layers?.slice(0, baseline.length).map((layer) => layer.id), baseline,
          'no baseline layers are removed');
        assert.ok(map.style.layers?.some((layer) => layer.id === 'platform-poi-pin'));
        map.off('load', applicationLoad);
        dispose();
        map.emit('load');
        assert.equal(map.visibility.length, 2);
        assert.equal(map.removed, 1);
      } finally { h.restore(); }
    }
  } finally { t.mock.timers.reset(); }
});

test('worker configuration failure is operational, never constructs, and cleans up before a successful remount', () => {
  const h = harness();
  try {
    h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
    h.throwOnConfiguration(new h.GPUInitializationError('configuration is not a constructor failure'));
    const issues: MapIssue[] = [];
    const dispose = mountSizedMap(h.container, h.library, {}, () => {
      assert.fail('configuration failure must not reach setup');
    }, (issue) => issues.push(issue));
    assert.deepEqual(issues, ['operational']);
    assert.equal(h.constructors, 0);
    h.resize();
    assert.equal(h.startup.length, 1);
    dispose(); dispose();
    assert.equal(h.windowHandlers.size, 0);
    assert.equal(h.observers.every((entry) => entry.disconnected), true);
    const fresh = { ...h.library, setWorkerUrl(url: string) { h.startup.push(url); } };
    const remount = mountSizedMap(h.container, fresh, {}, () => () => {}, () => {});
    assert.equal(h.constructors, 1);
    assert.deepEqual(h.startup, ['/maplibre-gl-csp-worker.js', '/maplibre-gl-csp-worker.js', 'Map']);
    remount(); remount();
    assert.equal(h.native.removed, 1);
  } finally { h.restore(); }
});

test('overlapping explorer and picker lifetimes each configure their worker before construction', () => {
  const h = harness();
  try {
    h.dimensions.clientWidth = h.dimensions.clientHeight = 100;
    const explorer = createMapExplorerSession(h.container, h.library, { categoryId: null, search: '' },
      { failure() { assert.fail('unexpected fallback'); }, publish() {}, select() {}, request: async () => [] });
    const explorerMap = h.native;
    const picker = mountSizedMap(h.container, h.library, {}, (map) => {
      const binding = bindLocationMap(map, () => { throw new Error('empty location'); },
        EMPTY_LOCATION, () => {}, () => true, false);
      return () => binding.dispose();
    }, () => {});
    const pickerMap = h.native;
    assert.deepEqual(h.startup, ['/maplibre-gl-csp-worker.js', 'Map', '/maplibre-gl-csp-worker.js', 'Map']);
    explorerMap.emit('load'); pickerMap.emit('load');
    assert.equal(h.frames.size, 2, 'each mounted map owns one coalesced frame');
    h.flushFrame();
    assert.equal(explorerMap.resized, 1); assert.equal(pickerMap.resized, 1);
    assert.equal(h.frames.size, 0);
    picker(); explorer.dispose();
    assert.equal(pickerMap.removed, 1);
    assert.equal(explorerMap.removed, 1);
  } finally { h.restore(); }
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
    map.emit('load'); h.flushFrame(); assert.equal(map.resized, 1); assert.equal(map.layers.length, 1);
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
    map.emit('error'); map.emit('load'); map.emit('error'); h.flushFrame();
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
