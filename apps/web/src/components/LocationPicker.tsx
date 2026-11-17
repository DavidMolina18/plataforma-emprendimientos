'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { bindLocationMap, createPhotonSearch, hasCoordinates, MAP_STYLE, MEDELLIN, mountAsyncResource } from './location-picker';
import type { LocationValue, SearchState } from './location-picker';

export function LocationPicker({ value, onChange }: { value: LocationValue; onChange: (value: LocationValue) => void }) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const current = useRef({ value, onChange });
  current.current = { value, onChange };
  const binding = useRef<ReturnType<typeof bindLocationMap> | null>(null);
  const search = useRef<ReturnType<typeof createPhotonSearch> | null>(null);
  const [query, setQuery] = useState('');
  const [state, setState] = useState<SearchState>({ status: 'idle', results: [] });
  const [mapError, setMapError] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    search.current = createPhotonSearch(setState);
    return () => { search.current?.cancel(); search.current = null; };
  }, []);

  useEffect(() => mountAsyncResource(() => import('maplibre-gl'), (gl) => {
    if (!container.current) return () => undefined;
    const initial = current.current.value;
    const map = new gl.Map({ container: container.current, style: MAP_STYLE,
      center: hasCoordinates(initial) ? [initial.longitude, initial.latitude] : MEDELLIN, zoom: 13,
      attributionControl: {} });
    try {
      const failed = () => setMapError(true);
      const loaded = () => { setMapError(false); map.resize(); };
      map.on('error', failed);
      map.on('load', loaded);
      const controller = bindLocationMap(map, () => {
        const element = document.createElement('div');
        element.className = 'location-marker';
        element.tabIndex = 0;
        element.setAttribute('role', 'button');
        element.setAttribute('aria-label', 'Ubicación seleccionada. Usa las flechas para moverla; Mayús para pasos mayores.');
        element.addEventListener('keydown', (event) => {
          if (binding.current?.move(event.key, event.shiftKey)) { event.preventDefault(); event.stopPropagation(); }
        });
        element.appendChild(document.createElement('span'));
        return new gl.Marker({ element, draggable: true });
      }, initial, (next) => current.current.onChange(next), () => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      binding.current = controller;
      const resize = () => map.resize();
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
      observer?.observe(container.current);
      window.addEventListener('resize', resize);
      const frame = requestAnimationFrame(resize);
      return () => {
        cancelAnimationFrame(frame);
        observer?.disconnect();
        window.removeEventListener('resize', resize);
        map.off('error', failed);
        map.off('load', loaded);
        binding.current = null;
        controller.dispose();
      };
    } catch (error) { map.remove(); throw error; }
  }, () => setMapError(true)), []);

  useEffect(() => {
    binding.current?.sync(value);
    search.current?.cancel();
    setState({ status: 'idle', results: [] });
    setQuery('');
    setActive(-1);
  }, [value.latitude, value.longitude, value.address]);

  const select = (next: LocationValue) => {
    search.current?.cancel();
    setState({ status: 'idle', results: [] });
    setQuery('');
    setActive(-1);
    if (binding.current) binding.current.select(next);
    else onChange(next);
  };

  return <div className="rounded-xl bg-carbon border border-slateVeil p-4 space-y-3">
    <label htmlFor={`${id}-search`} className="block text-sm text-mist">Buscar dirección</label>
    <input id={`${id}-search`} role="combobox" aria-autocomplete="list" aria-expanded={state.results.length > 0}
      aria-controls={`${id}-results`} aria-activedescendant={active >= 0 ? `${id}-result-${active}` : undefined}
      autoComplete="off" value={query} placeholder="Busca una dirección o lugar"
      onChange={(event) => { setQuery(event.target.value); setActive(-1); search.current?.query(event.target.value); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && (query || state.results.length)) {
          event.preventDefault(); event.stopPropagation(); search.current?.cancel(); setState({ status: 'idle', results: [] }); setQuery(''); setActive(-1);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          setActive((index) => state.results.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + state.results.length) % state.results.length : -1);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          if (state.results[active]) select(state.results[active]);
        }
      }} className="w-full bg-abyss border border-slateVeil rounded-lg p-3 text-luminous" />
    <p role="status" className="text-xs text-mist">
      {state.status === 'loading' ? 'Buscando…' : state.status === 'error' ? 'No fue posible buscar. Intenta de nuevo o selecciona en el mapa.'
        : state.status === 'ready' && !state.results.length ? 'Sin resultados.' : 'Selecciona en el mapa o busca una dirección.'}
    </p>
    <ul id={`${id}-results`} role="listbox" aria-label="Direcciones sugeridas" className="space-y-1">
      {state.results.map((result, index) => <li key={`${result.longitude}-${result.latitude}-${index}`} id={`${id}-result-${index}`}
        role="option" aria-selected={active === index}>
        <button type="button" onClick={() => select(result)} className={`w-full text-left p-2 rounded-lg text-sm ${active === index ? 'bg-slateVeil text-electricCyan' : 'text-luminous hover:bg-slateVeil'}`}>{result.address}</button>
      </li>)}
    </ul>
    {mapError && <p role="alert" className="text-sm text-amber-300">El mapa no está disponible. Puedes buscar o editar la dirección sin perder los demás datos.</p>}
    <div ref={container} aria-label="Mapa para seleccionar ubicación" className="h-72 w-full rounded-lg overflow-hidden" />
    <label htmlFor={`${id}-address`} className="block text-sm text-mist">Dirección seleccionada</label>
    <input id={`${id}-address`} value={value.address} maxLength={255} onChange={(event) => onChange({ ...value, address: event.target.value })}
      className="w-full bg-abyss border border-slateVeil rounded-lg p-3 text-luminous" />
    <p className="text-xs text-mist">{hasCoordinates(value) ? `${value.latitude.toFixed(6)}, ${value.longitude.toFixed(6)}` : 'Aún no has seleccionado un punto.'}</p>
    {hasCoordinates(value) && <button type="button" onClick={() => select({ latitude: null, longitude: null, address: value.address })} className="text-sm text-electricCyan">Quitar punto</button>}
  </div>;
}
