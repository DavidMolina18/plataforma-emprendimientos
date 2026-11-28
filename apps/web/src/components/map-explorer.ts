import type { Business } from '../types/business';
import { fetchMapBusinesses, type DiscoveryFilters, type MapBounds, type MapBusiness } from '../lib/map-businesses';

export function filterCatalog(businesses: Business[], filters: DiscoveryFilters): Business[] {
  const query = filters.search.trim().toLowerCase();
  return businesses.filter((business) => (!filters.categoryId || business.category_id === filters.categoryId)
    && (!query || [business.name, business.tagline, business.category?.name, business.story]
      .some((value) => value?.toLowerCase().includes(query))));
}

export function onlineBusinesses(businesses: Business[], filters: DiscoveryFilters): Business[] {
  return filterCatalog(businesses.filter((business) => business.modality === 'ONLINE' && business.status === 'APPROVED'), filters);
}

export function approvedContact(id: string, businesses: (Pick<Business, 'id'> & Partial<Pick<Business, 'status' | 'whatsapp'>>)[]): string | null {
  const contact = businesses.find((business) => business.id === id && business.status === 'APPROVED')?.whatsapp;
  return contact && /^\+?[1-9]\d{6,14}$/.test(contact) ? contact.replace(/\D/g, '') : null;
}

export function mapFeatures(rows: MapBusiness[]) {
  return {
    type: 'FeatureCollection' as const,
    features: rows.filter((row) => row.modality !== 'ONLINE'
      && Number.isFinite(row.lng) && Math.abs(row.lng) <= 180
      && Number.isFinite(row.lat) && Math.abs(row.lat) <= 90).map((row) => ({
      type: 'Feature' as const, id: row.id, properties: { id: row.id },
      geometry: { type: 'Point' as const, coordinates: [row.lng, row.lat] },
    })),
  };
}

export interface VisibleFeature {
  geometry: { type: string; coordinates?: unknown };
  properties: Record<string, unknown>;
}
export interface MarkerTarget { key: string; lng: number; lat: number; id?: string; clusterId?: number; count?: number }

/** Source tiles can repeat features. Native cluster members must never become logo pins. */
export function visibleMarkerTargets(features: VisibleFeature[], rows: MapBusiness[]): MarkerTarget[] {
  const ids = new Set(rows.filter((row) => row.modality !== 'ONLINE').map((row) => row.id));
  const targets = new Map<string, MarkerTarget>();
  for (const feature of features) {
    const coordinates = feature.geometry.coordinates;
    if (feature.geometry.type !== 'Point' || !Array.isArray(coordinates)) continue;
    const [lng, lat] = coordinates;
    if (typeof lng !== 'number' || typeof lat !== 'number' || !Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const { id, point_count: count, cluster_id: clusterId } = feature.properties;
    if (typeof count === 'number' && typeof clusterId === 'number') {
      const key = `cluster:${clusterId}`;
      targets.set(key, { key, lng, lat, clusterId, count });
    } else if (!('point_count' in feature.properties) && typeof id === 'string' && ids.has(id)) {
      const key = `business:${id}`;
      targets.set(key, { key, lng, lat, id });
    }
  }
  return Array.from(targets.values());
}

export function reconcileMarkers<T extends { remove(): void }>(
  markers: Map<string, T>, targets: MarkerTarget[], create: (target: MarkerTarget) => T,
  update: (marker: T, target: MarkerTarget, index: number) => void,
) {
  const visible = new Set(targets.map((target) => target.key));
  for (const [key, marker] of markers) if (!visible.has(key)) { marker.remove(); markers.delete(key); }
  targets.forEach((target, index) => {
    let marker = markers.get(target.key);
    if (!marker) { marker = create(target); markers.set(target.key, marker); }
    update(marker, target, index);
  });
}

export interface ExplorerState { rows: MapBusiness[]; loading: boolean; error: string | null }
type Timer = ReturnType<typeof setTimeout>;
interface Scheduler { set(callback: () => void, delay: number): Timer; clear(timer: Timer): void }
const scheduler: Scheduler = { set: (callback, delay) => setTimeout(callback, delay), clear: (timer) => clearTimeout(timer) };

/** Owns debounce and request lifetime; abort alone cannot guard already resolved promises. */
export function createViewportController(
  publish: (state: ExplorerState) => void,
  request = fetchMapBusinesses,
  clock: Scheduler = scheduler,
) {
  let generation = 0;
  let disposed = false;
  let timer: Timer | undefined;
  let abort: AbortController | undefined;
  const invalidate = () => {
    generation++;
    if (timer !== undefined) clock.clear(timer);
    timer = undefined;
    abort?.abort();
  };
  return {
    cancel() { invalidate(); },
    schedule(bounds: MapBounds, filters: DiscoveryFilters, delay = 350) {
      if (disposed) return;
      invalidate();
      const current = generation;
      publish({ rows: [], loading: true, error: null });
      timer = clock.set(() => {
        timer = undefined;
        const controller = new AbortController();
        abort = controller;
        void request(bounds, filters, controller.signal).then((rows) => {
          if (!disposed && current === generation) publish({ rows, loading: false, error: null });
        }, (error: unknown) => {
          if (!disposed && current === generation) publish({ rows: [], loading: false,
            error: error instanceof Error ? error.message : 'No fue posible explorar esta zona.' });
        });
      }, delay);
    },
    dispose() { disposed = true; invalidate(); },
  };
}
