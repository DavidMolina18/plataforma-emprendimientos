'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Business } from '../types/business';
import type { DiscoveryFilters, MapBusiness } from '../lib/map-businesses';
import { trackTelemetry } from '../lib/telemetry';
import { approvedContact, mapFeatures, onlineBusinesses, type ExplorerState } from './map-explorer';
import { createMapExplorerSession, safeMapImage } from './map-explorer-map';
import type { NearbyState } from './nearby-discovery';
import { nearbyMapRows } from '../lib/nearby-businesses';
import { formatDistance } from '../lib/formatDistance';
import type { NearbyMapInput } from './nearby-map';
import type { MapIssue } from './map-lifecycle';
import { dropRows } from '../lib/business-drops';
import { useDropClock } from '../lib/use-drop-clock';
import { DropBadge } from './DropBadge';
import { BookmarkButton } from './BookmarkButton';
import { DirectionsMenu } from './DirectionsMenu';
import { mapDestination } from '../lib/business-directions';
import { retainedSelection, savedBusinesses } from '../lib/saved-businesses';
import { openBusinesses } from '../lib/business-hours';
import { BusinessHoursBadge } from './BusinessHours';

interface Props { businesses: Business[]; savedIds?: ReadonlySet<string> | null; dropsOnly?: boolean; openOnly?: boolean; nearby?: NearbyState | null; categoryId: string | null; search: string; onGrid(): void; onNearbyRetry?(): void }

export default function MapExplorer({ businesses, savedIds = null, dropsOnly = false, openOnly = false, nearby = null, categoryId, search, onGrid, onNearbyRetry }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const session = useRef<ReturnType<typeof createMapExplorerSession> | null>(null);
  const filters = useRef<DiscoveryFilters>({ categoryId, search, dropsOnly });
  const nearbyInput = useMemo<NearbyMapInput | null>(() => nearby?.userLocation ? {
    location: nearby.userLocation, radiusKm: nearby.radiusKm,
    state: { rows: nearbyMapRows(nearby.rows), loading: nearby.loading, error: nearby.error },
  } : null, [nearby]);
  const latestNearby = useRef(nearbyInput);
  const latestSaved = useRef(savedIds);
  const latestOpenOnly = useRef(openOnly);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [mapIssue, setMapIssue] = useState<MapIssue>(null);
  const [state, setState] = useState<ExplorerState>({ rows: [], loading: true, error: null });
  const [selected, setSelected] = useState<MapBusiness | null>(null);
  const [railOpen, setRailOpen] = useState(true);
  const closeButton = useRef<HTMLButtonElement>(null);
  const selectionTrigger = useRef<HTMLElement | null>(null);
  const now = useDropClock(businesses);
  const digital = useMemo(() => openBusinesses(savedBusinesses(dropRows(onlineBusinesses(businesses, { categoryId, search }), dropsOnly, now), savedIds), openOnly, now), [businesses, categoryId, search, dropsOnly, now, savedIds, openOnly]);
  const contact = selected ? approvedContact(selected.id, nearby?.userLocation ? nearby.rows : businesses) : null;

  useLayoutEffect(() => {
    latestOpenOnly.current = openOnly;
    session.current?.setOpenOnly(openOnly);
  }, [openOnly]);

  useLayoutEffect(() => {
    latestSaved.current = savedIds;
    session.current?.setSaved(savedIds);
  }, [savedIds]);

  useLayoutEffect(() => {
    latestNearby.current = nearbyInput;
    session.current?.setNearby(nearbyInput);
  }, [nearbyInput]);

  useLayoutEffect(() => {
    filters.current = { categoryId, search, dropsOnly };
    setSelected(null);
    session.current?.setFilters(filters.current);
  }, [categoryId, search, dropsOnly]);

  useEffect(() => {
    let disposed = false;
    let current: ReturnType<typeof createMapExplorerSession> | null = null;
    setFailed(false);
    setMapIssue(null);
    setState({ rows: [], loading: true, error: null });
    const fail = () => { if (!disposed) { setFailed(true); setSelected(null); } };
    void import('maplibre-gl').then((library) => {
      if (disposed || !container.current) return;
      current = createMapExplorerSession(container.current, library, filters.current, {
        failure: fail,
        status: (issue) => { if (!disposed) setMapIssue(issue); },
        publish(next) {
          if (disposed) return;
          setState(next);
          setSelected((previous) => retainedSelection(previous, next.rows));
        },
        select(row) {
          if (disposed) return;
          selectionTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setSelected(row);
        },
      }, latestNearby.current, latestSaved.current, latestOpenOnly.current);
      session.current = current;
    }).catch(() => { if (!disposed) setMapIssue('operational'); });
    return () => { disposed = true; current?.dispose(); if (session.current === current) session.current = null; };
  }, [attempt]);

  useEffect(() => {
    if (!selected) return;
    closeButton.current?.focus({ preventScroll: true });
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setSelected(null); };
    document.addEventListener('keydown', close);
    return () => { document.removeEventListener('keydown', close); if (selectionTrigger.current?.isConnected) selectionTrigger.current.focus({ preventScroll: true }); };
  }, [selected?.id]);

  return <div data-map-explorer="viewport" className="h-[calc(100vh-220px)] min-h-[560px] rounded-2xl overflow-hidden border border-slateVeil/40 relative bg-carbon">
      <div ref={container} role="region" aria-label="Mapa de emprendimientos" className="h-full w-full [&_.maplibregl-ctrl-group]:!bg-carbon [&_.maplibregl-ctrl-icon]:invert" />
      {!selected && (state.loading || state.error || failed || mapIssue || mapFeatures(state.rows).features.length === 0) && <div data-map-explorer="status" className={`absolute left-3 top-3 right-16 z-10 max-w-sm overflow-y-auto rounded-xl bg-carbon/95 p-3 text-sm text-luminous shadow-lg ${railOpen ? 'max-h-[calc(100%-208px)] sm:max-h-[calc(100%-192px)]' : 'max-h-[calc(100%-124px)] sm:max-h-[calc(100%-108px)]'}`}>
        {failed ? <p role="alert">El mapa no está disponible porque no se pudo iniciar WebGL.</p>
          : mapIssue ? <p role="alert">{mapIssue === 'resource' ? 'Algunos recursos del mapa no pudieron cargar. Puedes seguir explorando.' : 'Ocurrió un problema al iniciar el mapa. Intenta de nuevo.'}</p>
          : state.error ? <p role="alert">{state.error}</p>
            : state.loading ? <p role="status">Explorando zona...</p>
              : <p role="status">No hay emprendimientos ubicados en esta zona con estos filtros.</p>}
        {(failed || mapIssue === 'operational' || state.error) && <button type="button" onClick={() => failed || mapIssue === 'operational' ? setAttempt((value) => value + 1) : nearby ? onNearbyRetry?.() : session.current?.retry()}
          className="mr-3 mt-2 rounded-lg px-3 py-2 bg-electricCyan text-deepInk font-bold focus-visible:outline focus-visible:outline-electricCyan">Reintentar</button>}
        <button type="button" onClick={onGrid} className="mt-2 rounded-lg px-3 py-2 underline focus-visible:outline focus-visible:outline-electricCyan">Ver grilla</button>
      </div>}
    {selected && <article data-map-explorer="preview" aria-label={`Vista previa de ${selected.name}`} className={`absolute left-3 top-3 right-16 z-10 max-w-sm overflow-y-auto rounded-2xl border border-slateVeil bg-carbon/95 backdrop-blur-md text-luminous shadow-xl ${railOpen ? 'bottom-[196px] sm:bottom-[180px]' : 'bottom-28 sm:bottom-24'}`}>
      {safeMapImage(selected.cover_image) && <img src={safeMapImage(selected.cover_image)!} alt={`Portada de ${selected.name}`} className="h-24 w-full object-cover sm:h-28" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
      <div className="space-y-2 p-3 sm:p-4">
        <button ref={closeButton} type="button" onClick={() => setSelected(null)} aria-label="Cerrar vista previa" className="float-right rounded-lg px-3 py-2 focus-visible:outline focus-visible:outline-electricCyan">Cerrar</button>
        <h2 className="text-lg font-bold">{selected.name}</h2>
        <DropBadge business={selected} variant="map" />
        <BusinessHoursBadge business={selected} />
        <p className="text-tealPulse">{selected.category_name}</p>
        {formatDistance(selected.distance_meters) && <p className="text-sm text-electricCyan">{formatDistance(selected.distance_meters)}</p>}
        {selected.address && <p className="text-sm">{selected.address}</p>}
        <div className="flex flex-wrap gap-4">
          <BookmarkButton businessId={selected.id} businessName={selected.name} />
          <DirectionsMenu key={selected.id} destination={mapDestination(selected)} businessId={selected.id} source="map" />
          <Link href={`/emprendimientos/${encodeURIComponent(selected.slug)}`} className="rounded-lg px-3 py-2 underline focus-visible:outline focus-visible:outline-electricCyan">Ver historia</Link>
          {contact && <a href={`https://wa.me/${contact}`} target="_blank" rel="noopener noreferrer" onClick={() => trackTelemetry({ businessId: selected.id, eventType: 'whatsapp_click', source: 'map' })} className="rounded-lg bg-electricCyan px-3 py-2 font-bold text-deepInk focus-visible:outline focus-visible:outline-electricCyan">WhatsApp</a>}
        </div>
      </div>
    </article>}

    <section data-map-explorer="rail" aria-label="Emprendimientos en línea" className={`absolute inset-x-3 bottom-12 sm:bottom-8 z-10 overflow-hidden rounded-2xl border border-slateVeil bg-carbon/95 backdrop-blur-md text-luminous shadow-xl ${railOpen ? 'h-[132px]' : 'h-12'}`}>
      <button type="button" aria-expanded={railOpen} aria-controls="online-business-rail" onClick={() => setRailOpen((value) => !value)} className="m-1 rounded-lg px-3 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-electricCyan">
        En línea ({digital.length}) · {railOpen ? 'Ocultar' : 'Mostrar'}
      </button>
      <div id="online-business-rail" hidden={!railOpen}>
        {digital.length ? <ul className="flex gap-2 overflow-x-auto px-3 pb-3 pt-1">{digital.map((business) => <li key={business.id} className="w-44 shrink-0 sm:w-52">
          <Link href={`/emprendimientos/${encodeURIComponent(business.slug)}`} className="flex h-16 items-center gap-2 rounded-xl border border-slateVeil/40 bg-carbon p-2 focus-visible:outline focus-visible:outline-electricCyan">
            {safeMapImage(business.logo_image) && <img src={safeMapImage(business.logo_image)!} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
             <span className="min-w-0"><span className="block truncate text-sm font-bold">{business.name}</span><span className="block truncate text-xs text-mist">{business.category?.name || 'En línea'}</span><BusinessHoursBadge business={business} /></span>
          </Link>
        </li>)}</ul> : <p className="p-2 text-sm text-mist">No hay emprendimientos en línea con estos filtros.</p>}
      </div>
    </section>
  </div>;
}
