import type { GeoJSONSource, Map as NativeMap, Marker } from 'maplibre-gl';
import type { DiscoveryFilters, MapBusiness, fetchMapBusinesses } from '../lib/map-businesses';
import { createViewportController, mapFeatures, reconcileMarkers, visibleMarkerTargets, type ExplorerState, type MarkerTarget } from './map-explorer';
import { radiusCircle, type NearbyMapInput } from './nearby-map';

const SOURCE = 'discovery-businesses';
const STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

export function safeMapImage(value: string | null): string | null {
  if (!value) return null;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}

/** Browser adapter; injected native library keeps module evaluation server-safe. */
export function createMapExplorerSession(
  container: HTMLElement, library: typeof import('maplibre-gl'), initialFilters: DiscoveryFilters,
  callbacks: { publish(state: ExplorerState): void; select(row: MapBusiness): void; failure(): void; request?: typeof fetchMapBusinesses },
  initialNearby: NearbyMapInput | null = null,
) {
  let map: NativeMap | undefined;
  let disposed = false;
  let loaded = false;
  let revision = 0;
  let rows: MapBusiness[] = [];
  let filters = initialFilters;
  let resize: ResizeObserver | undefined;
  let nearby = initialNearby;
  let userMarker: Marker | undefined;
  let radiusInstalled = false;
  let cameraKey: string | undefined;
  const markers = new Map<string, Marker>();
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clearMarkers = () => { for (const marker of markers.values()) marker.remove(); markers.clear(); };
  const publish = (state: ExplorerState) => {
    if (disposed) return;
    revision++;
    rows = state.rows;
    clearMarkers();
    const source = map?.getSource(SOURCE) as GeoJSONSource | undefined;
    source?.setData(mapFeatures(rows));
    callbacks.publish(state);
  };
  const controller = createViewportController(publish, callbacks.request);
  const clearNearby = () => {
    userMarker?.remove(); userMarker = undefined;
    if (map && radiusInstalled) {
      map.removeLayer('nearby-radius-line');
      map.removeLayer('nearby-radius-fill');
      map.removeSource('nearby-radius');
    }
    radiusInstalled = false;
    cameraKey = undefined;
  };
  const syncNearby = () => {
    if (!map || !loaded || disposed || !nearby) return;
    const { location, radiusKm } = nearby;
    if (!userMarker) {
      const point = document.createElement('div');
      point.setAttribute('role', 'img');
      point.setAttribute('aria-label', 'Tu ubicación');
      point.className = 'relative h-4 w-4 rounded-full border-2 border-white bg-[#33ddff]';
      const radar = document.createElement('span');
      radar.className = 'absolute -inset-2 rounded-full bg-[#33ddff]/40 motion-safe:animate-ping';
      point.appendChild(radar);
      userMarker = new library.Marker({ element: point }).setLngLat([location.lng, location.lat]).addTo(map);
    }
    userMarker.setLngLat([location.lng, location.lat]);
    const circle = radiusCircle(location, radiusKm);
    if (!radiusInstalled) {
      map.addSource('nearby-radius', { type: 'geojson', data: circle });
      map.addLayer({ id: 'nearby-radius-fill', type: 'fill', source: 'nearby-radius', paint: { 'fill-color': '#33ddff', 'fill-opacity': 0.07 } }, 'discovery-clusters');
      map.addLayer({ id: 'nearby-radius-line', type: 'line', source: 'nearby-radius', paint: { 'line-color': '#33ddff', 'line-width': 1.5, 'line-opacity': 0.5 } }, 'discovery-clusters');
      radiusInstalled = true;
    } else (map.getSource('nearby-radius') as GeoJSONSource).setData(circle);
    const key = `${location.lat}:${location.lng}:${radiusKm}`;
    if (key !== cameraKey) {
      cameraKey = key;
      map.flyTo({ center: [location.lng, location.lat], zoom: radiusKm === 1 ? 14.5 : radiusKm === 3 ? 13 : 12, duration: reduced() ? 0 : 900 });
    }
  };
  const schedule = (delay = 350) => {
    if (!map || !loaded || disposed || nearby) return;
    const bounds = map.getBounds();
    controller.schedule({ minLng: bounds.getWest(), minLat: bounds.getSouth(), maxLng: bounds.getEast(), maxLat: bounds.getNorth() }, filters, delay);
  };
  const activate = (target: MarkerTarget) => {
    if (!map || disposed) return;
    if (target.clusterId !== undefined) {
      const source = map.getSource(SOURCE) as GeoJSONSource | undefined;
      const current = revision;
      void source?.getClusterExpansionZoom(target.clusterId).then((zoom) => {
        if (!disposed && current === revision) map?.easeTo({ center: [target.lng, target.lat], zoom, duration: reduced() ? 0 : 450 });
      }).catch(() => { if (!disposed && current === revision) callbacks.failure(); });
    } else {
      const row = rows.find((item) => item.id === target.id);
      if (row) callbacks.select(row);
    }
  };
  const makeMarker = (target: MarkerTarget) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-electricCyan';
    Object.assign(button.style, { width: '40px', height: '40px', borderRadius: '50%', cursor: 'pointer' });
    if (target.clusterId !== undefined) {
      button.setAttribute('aria-label', `Ampliar grupo de ${target.count} emprendimientos`);
      button.style.background = 'transparent';
    } else {
      const row = rows.find((item) => item.id === target.id)!;
      button.setAttribute('aria-label', `Ver ${row.name}`);
      Object.assign(button.style, { background: '#151b24', border: '2px solid #33ddff', color: '#fff', overflow: 'hidden' });
      button.textContent = row.name.slice(0, 2);
      const url = safeMapImage(row.logo_url);
      if (url) {
        const image = document.createElement('img');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        Object.assign(image.style, { width: '100%', height: '100%', objectFit: 'cover' });
        image.onerror = () => { image.remove(); button.textContent = row.name.slice(0, 2); };
        image.src = url;
        button.replaceChildren(image);
      }
    }
    button.onclick = (event) => { event.stopPropagation(); activate(target); };
    return new library.Marker({ element: button }).setLngLat([target.lng, target.lat]).addTo(map!);
  };
  const syncMarkers = () => {
    if (!map || disposed || !loaded || !map.isSourceLoaded(SOURCE)) return;
    const center = map.getCenter().lng;
    const targets = visibleMarkerTargets(map.querySourceFeatures(SOURCE), rows).map((target) => ({
      ...target, lng: target.lng + 360 * Math.round((center - target.lng) / 360),
    })).filter((target) => {
      const point = map!.project([target.lng, target.lat]);
      return point.x >= 0 && point.y >= 0 && point.x <= container.clientWidth && point.y <= container.clientHeight;
    });
    reconcileMarkers(markers, targets, makeMarker, (marker, target, index) => {
      marker.setLngLat([target.lng, target.lat]);
      // Pixel offsets expose distinct colocated businesses without changing their coordinates.
      const peers = targets.filter((item) => item.id && item.lng === target.lng && item.lat === target.lat);
      const peerIndex = peers.findIndex((item) => item.key === target.key);
      marker.setOffset(peers.length > 1 ? [(peerIndex - (peers.length - 1) / 2) * 42, 0] : [0, 0]);
      marker.getElement().style.zIndex = String(index + 1);
    });
  };
  const onLoad = () => {
    if (!map || disposed) return;
    clearTimeout(loadTimeout);
    map.addSource(SOURCE, { type: 'geojson', data: mapFeatures(rows), cluster: true, clusterRadius: 50, clusterMaxZoom: 14 });
    map.addLayer({ id: 'discovery-clusters', type: 'circle', source: SOURCE, filter: ['has', 'point_count'],
      paint: { 'circle-color': '#33ddff', 'circle-radius': 22, 'circle-stroke-color': '#151b24', 'circle-stroke-width': 2 } });
    map.addLayer({ id: 'discovery-count', type: 'symbol', source: SOURCE, filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12 }, paint: { 'text-color': '#08111b' } });
    loaded = true;
    syncNearby();
    schedule(0);
  };
  const onMoveEnd = () => schedule();
  const onError = () => { if (!disposed) callbacks.failure(); };
  const loadTimeout = setTimeout(onError, 20000);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    revision++;
    clearTimeout(loadTimeout);
    controller.dispose();
    resize?.disconnect();
    clearMarkers();
    clearNearby();
    map?.off('load', onLoad);
    map?.off('moveend', onMoveEnd);
    map?.off('render', syncMarkers);
    map?.off('sourcedata', syncMarkers);
    map?.off('error', onError);
    map?.remove();
  };
  try {
    map = new library.Map({ container, style: STYLE, center: [-75.5812, 6.2442], zoom: 12.5, attributionControl: false });
    map.addControl(new library.NavigationControl(), 'top-right');
    map.addControl(new library.AttributionControl({ compact: false }), 'bottom-right');
    map.on('load', onLoad);
    map.on('moveend', onMoveEnd);
    map.on('render', syncMarkers);
    map.on('sourcedata', syncMarkers);
    map.on('error', onError);
    resize = new ResizeObserver(() => map?.resize());
    resize.observe(container);
  } catch (error) { dispose(); throw error; }
  if (nearby) publish(nearby.state);
  return { dispose, retry: () => schedule(0), setFilters(next: DiscoveryFilters) { filters = next; schedule(); },
    setNearby(next: NearbyMapInput | null) {
      if (disposed) return;
      const wasNearby = Boolean(nearby);
      nearby = next;
      if (next) {
        controller.cancel();
        publish(next.state);
        syncNearby();
      } else if (wasNearby) {
        map?.stop();
        clearNearby();
        schedule(0);
      }
    },
  };
}
