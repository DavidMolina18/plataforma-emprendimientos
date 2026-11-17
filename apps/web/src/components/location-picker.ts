import type { Map, Marker } from 'maplibre-gl';

export type LocationValue = { latitude: number | null; longitude: number | null; address: string };
export const EMPTY_LOCATION: LocationValue = { latitude: null, longitude: null, address: '' };
export const MEDELLIN: [number, number] = [-75.5812, 6.2442];
export const MAP_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

export function hasCoordinates(value: LocationValue): value is LocationValue & { latitude: number; longitude: number } {
  return typeof value.latitude === 'number' && Number.isFinite(value.latitude) && Math.abs(value.latitude) <= 90
    && typeof value.longitude === 'number' && Number.isFinite(value.longitude) && Math.abs(value.longitude) <= 180;
}

export function parsePhoton(input: unknown): LocationValue[] {
  if (!input || typeof input !== 'object' || !('features' in input) || !Array.isArray(input.features)) {
    throw new Error('Invalid geocoder response');
  }
  return input.features.flatMap((feature: unknown) => {
    if (!feature || typeof feature !== 'object') return [];
    const { geometry, properties } = feature as { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> };
    if (!Array.isArray(geometry?.coordinates) || !properties) return [];
    const [longitude, latitude] = geometry.coordinates;
    const street = [properties.street, properties.housenumber].filter((part) => typeof part === 'string' && part.trim()).join(' ');
    const address = [...new Set([properties.name, street, properties.city, properties.state, properties.country]
      .filter((part): part is string => typeof part === 'string' && Boolean(part.trim())))].join(', ');
    const value = { longitude, latitude, address };
    return hasCoordinates(value) && address ? [value] : [];
  }).slice(0, 5);
}

export type SearchState = { status: 'idle' | 'loading' | 'ready' | 'error'; results: LocationValue[] };

/** One search generation owns its timer and abort signal, even if fetch ignores abort. */
export function createPhotonSearch(publish: (state: SearchState) => void, send: typeof fetch = fetch) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let version = 0;
  function cancel() {
    version += 1;
    clearTimeout(timer);
    controller?.abort();
  }
  return {
    query(query: string) {
      cancel();
      const current = version;
      const trimmed = query.trim();
      if (!trimmed) { publish({ status: 'idle', results: [] }); return; }
      publish({ status: 'loading', results: [] });
      timer = setTimeout(async () => {
        controller = new AbortController();
        try {
          const response = await send(`https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=5&lat=6.2442&lon=-75.5812`, { signal: controller.signal, credentials: 'omit' });
          if (!response.ok) throw new Error('Geocoder unavailable');
          const results = parsePhoton(await response.json());
          if (version === current) publish({ status: 'ready', results });
        } catch {
          if (version === current) publish({ status: 'error', results: [] });
        }
      }, 400);
    },
    cancel,
  };
}

/** All map input paths share the controlled value; fallback center is never emitted. */
export function bindLocationMap(map: Map, makeMarker: () => Marker, initial: LocationValue,
  emit: (value: LocationValue) => void, reducedMotion: () => boolean) {
  let value = initial;
  let marker: Marker | undefined;
  const drag = () => {
    if (!marker) return;
    const { lng, lat } = marker.getLngLat();
    select({ latitude: lat, longitude: ((lng + 180) % 360 + 360) % 360 - 180, address: '' });
  };
  function sync(next: LocationValue, fly = false) {
    const moved = next.latitude !== value.latitude || next.longitude !== value.longitude;
    value = next;
    if (!hasCoordinates(next)) { marker?.remove(); marker = undefined; return; }
    if (!marker) {
      marker = makeMarker();
      marker.on('dragend', drag);
      marker.setLngLat([next.longitude, next.latitude]);
      marker.addTo(map);
    }
    marker.setLngLat([next.longitude, next.latitude]);
    if (fly || moved) map.flyTo({ center: [next.longitude, next.latitude], zoom: 15, duration: reducedMotion() ? 0 : 700 });
  }
  function select(next: LocationValue, fly = false) { sync(next, fly); emit(next); }
  const click = (event: { lngLat: { lat: number; lng: number } }) => {
    const longitude = ((event.lngLat.lng + 180) % 360 + 360) % 360 - 180;
    select({ latitude: event.lngLat.lat, longitude, address: '' });
  };
  map.on('click', click);
  sync(initial);
  return {
    sync,
    select: (next: LocationValue) => select(next, true),
    move(key: string, shift = false) {
      if (!marker) return false;
      const deltas: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const delta = deltas[key];
      if (!delta) return false;
      const point = map.project(marker.getLngLat());
      const step = shift ? 10 : 1;
      const next = map.unproject([point.x + delta[0] * step, point.y + delta[1] * step]);
      select({ latitude: Math.max(-90, Math.min(90, next.lat)), longitude: ((next.lng + 180) % 360 + 360) % 360 - 180, address: '' });
      return true;
    },
    dispose() { map.off('click', click); marker?.off('dragend', drag); marker?.remove(); map.remove(); },
  };
}

/** Cleanup remains correct when an asynchronous browser-only import resolves after unmount. */
export function mountAsyncResource<T>(load: () => Promise<T>, mount: (module: T) => () => void, fail: () => void) {
  let canceled = false;
  let dispose: (() => void) | undefined;
  void load().then((module) => { if (!canceled) dispose = mount(module); }).catch(() => { if (!canceled) fail(); });
  return () => { canceled = true; dispose?.(); };
}
