import type { Business, CatalogBusiness } from '../types/business';
import type { DiscoveryFilters } from '../lib/map-businesses';
import { fetchNearbyBusinesses, type NearbyBusiness, type NearbyRadius, type UserLocation } from '../lib/nearby-businesses';
import { filterCatalog } from './map-explorer';

export interface NearbyState {
  userLocation: UserLocation | null;
  radiusKm: NearbyRadius;
  rows: NearbyBusiness[];
  loading: boolean;
  isLocating: boolean;
  error: string | null;
}
export const emptyNearbyState = (): NearbyState => ({ userLocation: null, radiusKm: 3, rows: [], loading: false, isLocating: false, error: null });

export function catalogDiscoveryRows(businesses: Business[], filters: DiscoveryFilters, nearby: NearbyState): CatalogBusiness[] {
  return nearby.userLocation ? nearby.rows : filterCatalog(businesses, filters);
}

/** Browser callbacks and requests have independent generations; neither can outlive reset. */
export function createNearbyDiscovery(publish: (state: NearbyState) => void,
  initialFilters: DiscoveryFilters, request = fetchNearbyBusinesses) {
  let state = emptyNearbyState();
  let filters = initialFilters;
  let disposed = false;
  let geoGeneration = 0;
  let requestGeneration = 0;
  let abort: AbortController | undefined;
  const emit = (patch: Partial<NearbyState>) => { state = { ...state, ...patch }; if (!disposed) publish(state); };
  const invalidate = () => { requestGeneration++; abort?.abort(); };
  const load = () => {
    invalidate();
    if (disposed || !state.userLocation) return;
    const current = requestGeneration;
    abort = new AbortController();
    emit({ rows: [], loading: true, error: null });
    void request({ ...filters, location: state.userLocation, radiusKm: state.radiusKm }, abort.signal).then((rows) => {
      if (!disposed && current === requestGeneration) emit({ rows, loading: false });
    }, (error: unknown) => {
      if (!disposed && current === requestGeneration) emit({ rows: [], loading: false,
        error: error instanceof Error ? error.message : 'No se pudieron cargar los emprendimientos cercanos.' });
    });
  };
  return {
    locate(geolocation?: Pick<Geolocation, 'getCurrentPosition'>) {
      if (disposed) return;
      const current = ++geoGeneration;
      if (!geolocation) { emit({ isLocating: false, error: 'Este navegador no admite geolocalización.' }); return; }
      emit({ isLocating: true, error: null });
      const fail = (code: number) => {
        if (disposed || current !== geoGeneration) return;
        emit({ isLocating: false, error: code === 1 ? 'Permiso de ubicación denegado. Puedes habilitarlo en tu navegador.'
          : code === 3 ? 'La solicitud de ubicación tardó demasiado. Inténtalo de nuevo.' : 'No se pudo obtener tu ubicación. Inténtalo de nuevo.' });
      };
      try {
        geolocation.getCurrentPosition((position) => {
          if (disposed || current !== geoGeneration) return;
          const { latitude: lat, longitude: lng } = position.coords;
          if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lng) || Math.abs(lng) > 180) { fail(2); return; }
          emit({ userLocation: { lat, lng }, isLocating: false });
          load();
        }, (error) => fail(error.code), { timeout: 10000, maximumAge: 0, enableHighAccuracy: false });
      } catch { fail(2); }
    },
    setFilters(next: DiscoveryFilters) {
      if (disposed || (next.categoryId === filters.categoryId && next.search === filters.search)) return;
      filters = next; load();
    },
    setRadius(radiusKm: NearbyRadius) { if (!disposed && radiusKm !== state.radiusKm) { emit({ radiusKm }); load(); } },
    retry() { load(); },
    reset() { if (disposed) return; geoGeneration++; invalidate(); state = emptyNearbyState(); publish(state); },
    dispose() { disposed = true; geoGeneration++; invalidate(); state = emptyNearbyState(); },
  };
}
