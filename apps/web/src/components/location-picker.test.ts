import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Map, Marker } from 'maplibre-gl';
import { bindLocationMap, createPhotonSearch, EMPTY_LOCATION, mountAsyncResource, parsePhoton } from './location-picker';
import type { LocationValue, SearchState } from './location-picker';

const place = { latitude: 6.2, longitude: -75.5, address: 'Selected address' };
const photon = { features: [{ geometry: { coordinates: [-75.5, 6.2] }, properties: { name: 'Place', city: 'Medellín' } }] };
const flush = async () => { await new Promise<void>((resolve) => setImmediate(resolve)); };

test('Photon parsing validates shape, coordinate ordering/ranges and labels', () => {
  assert.deepEqual(parsePhoton(photon), [{ latitude: 6.2, longitude: -75.5, address: 'Place, Medellín' }]);
  assert.deepEqual(parsePhoton({ features: [null, {}, { geometry: { coordinates: ['1', 2] }, properties: { name: 'Bad' } }] }), []);
  assert.throws(() => parsePhoton({}));
  assert.deepEqual(parsePhoton({ features: [] }), []);
});

test('search debounces exactly 400ms, encodes query, aborts stale requests and cancels on dispose', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const states: SearchState[] = [];
  const requests: { url: string; signal: AbortSignal; resolve: (value: Response) => void }[] = [];
  const send = ((url: string, init: RequestInit) => new Promise<Response>((resolve) => {
    requests.push({ url, signal: init.signal as AbortSignal, resolve });
  })) as typeof fetch;
  const search = createPhotonSearch((state) => states.push(state), send);
  search.query('old');
  t.mock.timers.tick(399);
  assert.equal(requests.length, 0);
  t.mock.timers.tick(1);
  assert.equal(requests.length, 1);
  search.query('Café & tienda');
  assert.equal(requests[0].signal.aborted, true);
  t.mock.timers.tick(400);
  assert.equal(requests[1].url, 'https://photon.komoot.io/api/?q=Caf%C3%A9%20%26%20tienda&limit=5&lat=6.2442&lon=-75.5812');
  requests[1].resolve(Response.json(photon));
  await flush();
  const latest = states.at(-1);
  assert.equal(latest?.status, 'ready');
  requests[0].resolve(Response.json({ features: [] }));
  await flush();
  assert.equal(states.at(-1), latest);
  search.query('pending');
  search.cancel();
  t.mock.timers.tick(400);
  assert.equal(requests.length, 2);
  search.query('inflight');
  t.mock.timers.tick(400);
  search.cancel();
  assert.equal(requests[2].signal.aborted, true);
  requests[2].resolve(Response.json(photon));
  await flush();
  assert.equal(states.at(-1)?.status, 'loading');
});

test('search exposes empty/error/malformed responses and blank queries without provider traffic', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let state: SearchState = { status: 'idle', results: [] };
  let response: unknown = { features: [] };
  let ok = true;
  const search = createPhotonSearch((next) => { state = next; }, (async () => Response.json(response, { status: ok ? 200 : 500 })) as typeof fetch);
  for (const [payload, success, status] of [[{ features: [] }, true, 'ready'], [{}, true, 'error'], [null, false, 'error']] as const) {
    response = payload; ok = success;
    search.query('query'); t.mock.timers.tick(400); await flush();
    assert.equal(state.status, status);
    assert.deepEqual(state.results, []);
  }
  search.query('  ');
  assert.equal(state.status, 'idle');
  search.cancel();
});

test('map controller unifies click, drag, keyboard and result; sync never emits or invents fallback', () => {
  const events = new globalThis.Map<string, (event: any) => void>();
  const drags = new globalThis.Map<string, () => void>();
  const emitted: LocationValue[] = [];
  const flights: any[] = [];
  let position = { lng: 0, lat: 0 };
  let removed = 0;
  let markerRemoved = 0;
  let made = 0;
  const map = {
    on: (key: string, fn: any) => { events.set(key, fn); },
    off: (key: string) => { events.delete(key); },
    flyTo: (options: any) => { flights.push(options); },
    project: () => ({ x: 0, y: 0 }), unproject: ([x, y]: number[]) => ({ lng: x, lat: y }),
    remove: () => { removed += 1; },
  } as unknown as Map;
  const marker = {
    on(key: string, fn: () => void) { drags.set(key, fn); return this; },
    off(key: string) { drags.delete(key); return this; },
    addTo() { return this; },
    setLngLat([lng, lat]: number[]) { position = { lng, lat }; return this; },
    getLngLat: () => position,
    remove() { markerRemoved += 1; return this; },
  } as unknown as Marker;
  const binding = bindLocationMap(map, () => { made += 1; return marker; }, EMPTY_LOCATION, (value) => emitted.push(value), () => true);
  assert.equal(made, 0);
  assert.deepEqual(emitted, []);
  binding.sync(place);
  assert.equal(made, 1);
  assert.deepEqual(position, { lng: -75.5, lat: 6.2 });
  assert.deepEqual(emitted, []);
  binding.sync({ ...place, address: 'External edit' });
  assert.equal(made, 1);
  binding.select(place);
  assert.deepEqual(emitted.at(-1), place);
  assert.equal(flights.at(-1).duration, 0);
  events.get('click')!({ lngLat: { lng: 0, lat: 0 } });
  assert.deepEqual(emitted.at(-1), { latitude: 0, longitude: 0, address: '' });
  position = { lng: 5, lat: 7 };
  drags.get('dragend')!();
  assert.deepEqual(emitted.at(-1), { latitude: 7, longitude: 5, address: '' });
  assert.equal(binding.move('ArrowRight', true), true);
  assert.deepEqual(emitted.at(-1), { latitude: 0, longitude: 10, address: '' });
  assert.equal(binding.move('Enter'), false);
  binding.sync(EMPTY_LOCATION);
  assert.ok(markerRemoved);
  binding.dispose();
  assert.equal(removed, 1);
  assert.equal(events.size, 0);
});

test('async map import canceled before mount cannot create a map; mounted cleanup and failure run once', async () => {
  let resolve!: (value: number) => void;
  let mounted = 0;
  let removed = 0;
  let failures = 0;
  const stop = mountAsyncResource(() => new Promise<number>((done) => { resolve = done; }), () => { mounted += 1; return () => { removed += 1; }; }, () => { failures += 1; });
  stop(); resolve(1); await flush();
  assert.equal(mounted, 0);
  const cleanup = mountAsyncResource(async () => 1, () => { mounted += 1; return () => { removed += 1; }; }, () => { failures += 1; });
  await flush(); cleanup();
  assert.equal(mounted, 1); assert.equal(removed, 1);
  mountAsyncResource(async () => { throw new Error('Mock import failure'); }, () => () => undefined, () => { failures += 1; });
  await flush(); assert.equal(failures, 1);
});
