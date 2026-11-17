'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { motion, useReducedMotion } from 'framer-motion';
import { Search } from 'lucide-react';
import type { Business } from '../types/business';
import { API_BASE } from '../lib/api';
import { CategoryFilter } from './CategoryFilter';
import { BusinessGrid } from './BusinessGrid';
import { filterCatalog } from './map-explorer';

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
  const handleSelectCategory = async (categoryId: string | null) => {
    setSelectedCategory(categoryId);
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
    return filterCatalog(businesses, { categoryId: selectedCategory, search: searchQuery });
  }, [businesses, selectedCategory, searchQuery]);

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
        {viewMode === 'map' ? <MapExplorer businesses={initialBusinesses} categoryId={selectedCategory} search={searchQuery} onGrid={() => setViewMode('grid')} /> : <BusinessGrid
          businesses={filteredBusinesses}
          isLoading={isLoadingCategory}
        />}
      </div>
    </section>
  );
}
