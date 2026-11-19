'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, Target, X } from 'lucide-react';
import type { Business } from '../types/business';
import { API_BASE } from '../lib/api';
import { CategoryFilter } from './CategoryFilter';
import { BusinessGrid } from './BusinessGrid';
import { catalogDiscoveryRows, createNearbyDiscovery, emptyNearbyState } from './nearby-discovery';

const MapExplorer = dynamic(() => import('./MapExplorer'), { ssr: false,
  loading: () => <p role="status" className="p-6 text-mist">Cargando mapa...</p> });

interface CatalogExplorerProps {
  initialBusinesses: Business[];
}

export function CatalogExplorer({ initialBusinesses }: CatalogExplorerProps) {
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const reducedMotion = useReducedMotion();
  const [isLoadingCategory, setIsLoadingCategory] = useState(false);
  const categoryRequest = useRef(0);
  const categoryAbort = useRef<AbortController | null>(null);
  const [nearby, setNearby] = useState(emptyNearbyState);
  const nearbySession = useRef<ReturnType<typeof createNearbyDiscovery> | null>(null);
  useEffect(() => {
    const current = createNearbyDiscovery(setNearby, { categoryId: null, search: '' });
    nearbySession.current = current;
    return () => { current.dispose(); nearbySession.current = null; };
  }, []);
  useEffect(() => { nearbySession.current?.setFilters({ categoryId: selectedCategory, search: searchQuery }); }, [selectedCategory, searchQuery]);
  useEffect(() => {
    if (nearby.userLocation) {
      categoryRequest.current++;
      categoryAbort.current?.abort();
      setIsLoadingCategory(false);
    }
  }, [nearby.userLocation]);
  useEffect(() => () => { categoryRequest.current++; categoryAbort.current?.abort(); }, []);

  // Extract unique categories from businesses or their relations
  const categories = useMemo(() => {
    const map = new Map<string, string>();
    initialBusinesses.forEach((b) => {
      if (b.category && b.category.id) {
        map.set(b.category.id, b.category.name);
      } else if (b.category_id) {
        map.set(b.category_id, 'Categoría');
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [initialBusinesses]);

  // Handle category selection
  const handleSelectCategory = async (categoryId: string | null, forceNormal = false) => {
    setSelectedCategory(categoryId);
    if (nearby.userLocation && !forceNormal) return;
    const generation = ++categoryRequest.current;
    categoryAbort.current?.abort();
    const controller = new AbortController();
    categoryAbort.current = controller;
    setBusinesses(initialBusinesses);
    setIsLoadingCategory(true);
      try {
        const url = new URL(`${API_BASE}/businesses`);
        if (categoryId) {
          url.searchParams.set('categoryId', categoryId);
        }
        const res = await fetch(url.toString(), {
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
  };

  // Filter businesses locally by search query
  const filteredBusinesses = useMemo(() => {
    return catalogDiscoveryRows(businesses, { categoryId: selectedCategory, search: searchQuery }, nearby);
  }, [businesses, selectedCategory, searchQuery, nearby]);

  const resetNearby = () => {
    nearbySession.current?.reset();
    void handleSelectCategory(selectedCategory, true);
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
        <button type="button" disabled={nearby.isLocating} aria-busy={nearby.isLocating} aria-pressed={Boolean(nearby.userLocation)}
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
        {viewMode === 'map' ? <MapExplorer businesses={initialBusinesses} nearby={nearby.userLocation ? nearby : null} onNearbyRetry={() => nearbySession.current?.retry()} categoryId={selectedCategory} search={searchQuery} onGrid={() => setViewMode('grid')} /> : <BusinessGrid
          businesses={filteredBusinesses}
          isLoading={nearby.userLocation ? nearby.loading : isLoadingCategory}
        />}
      </div>
    </section>
  );
}
