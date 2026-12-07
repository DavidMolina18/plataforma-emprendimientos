'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, Target, X } from 'lucide-react';
import type { Business } from '../types/business';
import { API_BASE } from '../lib/api';
import { CategoryFilter } from './CategoryFilter';
import { BusinessGrid } from './BusinessGrid';
import { catalogDiscoveryRows, createNearbyDiscovery, emptyNearbyState } from './nearby-discovery';
import { catalogCategoryUrl, resolveCatalogCategory } from './catalog-category';
import type { SpotlightCategory } from '../lib/spotlight-search';
import { dropRows } from '../lib/business-drops';
import { useDropClock } from '../lib/use-drop-clock';
import { useFavorites } from '../context/FavoritesContext';
import { savedBusinesses } from '../lib/saved-businesses';
import { openBusinesses } from '../lib/business-hours';

const MapExplorer = dynamic(() => import('./MapExplorer'), { ssr: false,
  loading: () => <p role="status" className="p-6 text-mist">Cargando mapa...</p> });

interface CatalogExplorerProps {
  initialBusinesses: Business[];
  categories: SpotlightCategory[];
}

export function CatalogExplorer({ initialBusinesses, categories }: CatalogExplorerProps) {
  const queryParams = useSearchParams().toString();
  const { id: selectedCategory, invalid: invalidCategory } = resolveCatalogCategory(queryParams, categories);
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [searchQuery, setSearchQuery] = useState('');
  const [dropsOnly, setDropsOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const favorites = useFavorites();
  const [savedOnly, setSavedOnly] = useState(false);
  const savedIds = savedOnly && favorites.available ? favorites.favoriteIds : null;
  useEffect(() => { if (!favorites.available) setSavedOnly(false); }, [favorites.available]);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const reducedMotion = useReducedMotion();
  const [isLoadingCategory, setIsLoadingCategory] = useState(false);
  const categoryRequest = useRef(0);
  const categoryAbort = useRef<AbortController | null>(null);
  const [nearby, setNearby] = useState(emptyNearbyState);
  const nearbySession = useRef<ReturnType<typeof createNearbyDiscovery> | null>(null);
  const now = useDropClock([...businesses, ...nearby.rows]);
  useEffect(() => {
    const current = createNearbyDiscovery(setNearby, { categoryId: null, search: '' });
    nearbySession.current = current;
    return () => { current.dispose(); nearbySession.current = null; };
  }, []);
  useEffect(() => {
    if (!invalidCategory) nearbySession.current?.setFilters({ categoryId: selectedCategory, search: searchQuery });
  }, [selectedCategory, searchQuery, invalidCategory]);
  useEffect(() => () => { categoryRequest.current++; categoryAbort.current?.abort(); }, []);

  const loadCategory = useCallback(async (categoryId: string | null) => {
    const generation = ++categoryRequest.current;
    categoryAbort.current?.abort();
    const controller = new AbortController();
    categoryAbort.current = controller;
    setIsLoadingCategory(true);
      try {
        const url = new URL(`${API_BASE}/businesses`);
        if (categoryId) {
          url.searchParams.set('categoryId', categoryId);
        }
        const res = await fetch(url.toString(), {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          if (generation === categoryRequest.current && Array.isArray(json.data)) {
            setBusinesses(json.data);
          }
        }
      } catch (err) {
        if (generation === categoryRequest.current && !controller.signal.aborted) console.error('Failed to filter by category:', err);
      } finally {
        if (generation === categoryRequest.current) setIsLoadingCategory(false);
      }
  }, []);

  useEffect(() => {
    if (invalidCategory) {
      categoryRequest.current++;
      categoryAbort.current?.abort();
      setIsLoadingCategory(false);
      return;
    }
    // Refresh on mount/SPA restoration too; nearby still needs fresh online-rail data.
    void loadCategory(selectedCategory);
  }, [selectedCategory, invalidCategory, loadCategory, initialBusinesses]);

  useEffect(() => {
    const restore = () => {
      if (invalidCategory) return;
      if (nearby.userLocation) nearbySession.current?.retry();
      void loadCategory(selectedCategory);
    };
    const visible = () => { if (document.visibilityState === 'visible') restore(); };
    window.addEventListener('focus', restore);
    window.addEventListener('pageshow', restore);
    window.addEventListener('business-drops-changed', restore);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('focus', restore);
      window.removeEventListener('pageshow', restore);
      window.removeEventListener('business-drops-changed', restore);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [invalidCategory, nearby.userLocation, selectedCategory, loadCategory]);

  const handleSelectCategory = (categoryId: string | null) => {
    const slug = categoryId ? categories.find((category) => category.id === categoryId)?.slug : null;
    if (slug === undefined) return;
    const next = catalogCategoryUrl(window.location.href, slug);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.pushState(null, '', next);
    }
  };

  // Filter businesses locally by search query
  const filteredBusinesses = useMemo(() => {
    return openBusinesses(savedBusinesses(dropRows(catalogDiscoveryRows(businesses, { categoryId: selectedCategory, search: searchQuery }, nearby), dropsOnly, now), savedIds), openOnly, now);
  }, [businesses, selectedCategory, searchQuery, nearby, dropsOnly, now, savedIds, openOnly]);

  const resetNearby = () => {
    nearbySession.current?.reset();
    if (!invalidCategory) void loadCategory(selectedCategory);
  };

  return (
    <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
      {/* Search Input */}
      <div className="max-w-xl mx-auto mb-10">
        <div className="relative flex items-center">
          <Search className="absolute left-4 w-5 h-5 text-mist pointer-events-none" />
          <input
            type="text"
            aria-label="Buscar emprendimientos"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre, categoría o producto..."
            className="w-full pl-12 pr-4 py-3.5 rounded-full bg-slateVeil/50 border border-slateVeil text-luminous placeholder-mist text-sm sm:text-base focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all duration-200 shadow-inner"
          />
        </div>
      </div>

      {/* Category Filter */}
      <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
        <button type="button" aria-pressed={savedOnly && favorites.available} disabled={!favorites.available}
          aria-busy={favorites.loading} onClick={() => setSavedOnly((value) => !value)}
          className={`rounded-full border border-electricCyan px-4 py-2 focus-visible:outline focus-visible:outline-electricCyan disabled:opacity-50 ${savedOnly && favorites.available ? 'bg-electricCyan text-deepInk' : 'text-electricCyan'}`}>
          Mis guardados ({favorites.favoriteIds.size})
        </button>
        <button type="button" aria-pressed={dropsOnly} onClick={() => setDropsOnly((value) => !value)}
          className={`rounded-full border border-electricCyan px-4 py-2 focus-visible:outline focus-visible:outline-electricCyan ${dropsOnly ? 'bg-electricCyan text-deepInk' : 'text-electricCyan'}`}>
          Drops activos
        </button>
        <button type="button" aria-pressed={openOnly} onClick={() => setOpenOnly((value) => !value)}
          className={`rounded-full border border-emerald-500/30 px-4 py-2 focus-visible:outline focus-visible:outline-emerald-400 ${openOnly ? 'bg-emerald-500/10 text-emerald-400' : 'text-mist'}`}>
          Abiertos ahora
        </button>
        <button type="button" disabled={nearby.isLocating || invalidCategory} aria-busy={nearby.isLocating} aria-pressed={Boolean(nearby.userLocation)}
          onClick={() => nearbySession.current?.locate(navigator.geolocation)}
          className="flex items-center gap-2 rounded-full border border-electricCyan px-4 py-2 text-electricCyan disabled:opacity-50 focus-visible:outline focus-visible:outline-electricCyan">
          <Target aria-hidden="true" className="h-4 w-4" />{nearby.isLocating ? 'Buscando ubicación...' : 'Cerca de mí'}
        </button>
        {nearby.userLocation && <div role="group" aria-label="Radio de búsqueda" className="flex flex-wrap gap-2">
          {([1, 3, 5, null] as const).map((radius) => <button key={radius ?? 'city'} type="button"
            aria-pressed={nearby.radiusKm === radius} onClick={() => nearbySession.current?.setRadius(radius)}
            className={`rounded-full border border-electricCyan/40 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-electricCyan ${nearby.radiusKm === radius ? 'bg-electricCyan text-deepInk' : 'text-electricCyan'}`}>
            {radius === null ? 'Toda la ciudad' : `${radius} km`}
          </button>)}
        </div>}
        {(nearby.userLocation || nearby.isLocating || nearby.error) && <button type="button" onClick={resetNearby} aria-label="Desactivar búsqueda cercana"
          className="rounded-full p-2 text-mist focus-visible:outline focus-visible:outline-electricCyan"><X aria-hidden="true" className="h-5 w-5" /></button>}
      </div>
      {favorites.loading && <p role="status" className="mb-4 text-center text-sm text-mist">Consultando guardados...</p>}
      {nearby.error && <div role="alert" className="mb-4 text-center text-mist">{nearby.error}
        {nearby.userLocation && <button type="button" onClick={() => nearbySession.current?.retry()} className="ml-2 text-electricCyan underline">Reintentar</button>}
      </div>}
        <div className="mb-10 flex flex-wrap items-center justify-center gap-4">
          {categories.length > 0 &&
          <CategoryFilter
            categories={categories}
            selectedCategoryId={selectedCategory}
            onSelectCategory={handleSelectCategory}
          />}
          <div role="group" aria-label="Vista del catálogo" className="flex shrink-0 rounded-full border border-slateVeil bg-carbon p-1">
            {(['grid', 'map'] as const).map((mode) => <button key={mode} type="button" aria-pressed={viewMode === mode}
              onClick={() => setViewMode(mode)} className={`relative rounded-full px-5 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electricCyan ${viewMode === mode ? 'text-deepInk font-bold' : 'text-mist'}`}>
              {viewMode === mode && <motion.div layoutId="viewModeIndicator" transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 30 }} className="absolute inset-0 rounded-full bg-electricCyan" />}
              <span className="relative">{mode === 'grid' ? 'Grilla' : 'Mapa'}</span>
            </button>)}
          </div>
        </div>

      {/* Discovery Grid */}
      <div className="mt-6">
        {invalidCategory ? <p role="status" className="py-8 text-center text-mist">
          La categoría no está disponible. <button type="button" onClick={() => handleSelectCategory(null)}
            className="rounded text-electricCyan underline focus-visible:outline focus-visible:outline-electricCyan">Ver todas las categorías</button>
        </p> : viewMode === 'map' ? <MapExplorer businesses={businesses} dropsOnly={dropsOnly} nearby={nearby.userLocation ? nearby : null} openOnly={openOnly} savedIds={savedIds} onNearbyRetry={() => nearbySession.current?.retry()} categoryId={selectedCategory} search={searchQuery} onGrid={() => setViewMode('grid')} /> : <BusinessGrid
          businesses={filteredBusinesses}
          isLoading={(savedIds !== null && favorites.loading) || (nearby.userLocation ? nearby.loading : isLoadingCategory)}
        />}
      </div>
    </section>
  );
}
