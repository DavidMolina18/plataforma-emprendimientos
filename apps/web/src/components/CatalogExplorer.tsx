'use client';

import { useState, useMemo, useTransition } from 'react';
import { Search } from 'lucide-react';
import type { Business, Category } from '../types/business';
import { CategoryFilter } from './CategoryFilter';
import { BusinessGrid } from './BusinessGrid';

interface CatalogExplorerProps {
  initialBusinesses: Business[];
}

export function CatalogExplorer({ initialBusinesses }: CatalogExplorerProps) {
  const [businesses, setBusinesses] = useState<Business[]>(initialBusinesses);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isLoadingCategory, setIsLoadingCategory] = useState(false);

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

    // If we want to fetch filtered businesses directly from API
    setIsLoadingCategory(true);
    startTransition(async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
        const url = new URL(`${apiUrl}/api/v1/businesses`);
        if (categoryId) {
          url.searchParams.set('categoryId', categoryId);
        }
        const res = await fetch(url.toString(), {
          headers: { Accept: 'application/json' },
        });
        if (res.ok) {
          const json = await res.json();
          if (json.data) {
            setBusinesses(json.data);
          }
        }
      } catch (err) {
        console.error('Failed to filter by category:', err);
      } finally {
        setIsLoadingCategory(false);
      }
    });
  };

  // Filter businesses locally by search query
  const filteredBusinesses = useMemo(() => {
    if (!searchQuery.trim()) return businesses;
    const query = searchQuery.toLowerCase().trim();
    return businesses.filter((b) => {
      const matchName = b.name.toLowerCase().includes(query);
      const matchTagline = b.tagline?.toLowerCase().includes(query);
      const matchCategory = b.category?.name.toLowerCase().includes(query);
      const matchStory = b.story?.toLowerCase().includes(query);
      return matchName || matchTagline || matchCategory || matchStory;
    });
  }, [businesses, searchQuery]);

  return (
    <section className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
      {/* Search Input */}
      <div className="max-w-xl mx-auto mb-10">
        <div className="relative flex items-center">
          <Search className="absolute left-4 w-5 h-5 text-mist pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre, categoría o producto..."
            className="w-full pl-12 pr-4 py-3.5 rounded-full bg-slateVeil/50 border border-slateVeil text-luminous placeholder-mist text-sm sm:text-base focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all duration-200 shadow-inner"
          />
        </div>
      </div>

      {/* Category Filter */}
      {categories.length > 0 && (
        <div className="mb-10">
          <CategoryFilter
            categories={categories}
            selectedCategoryId={selectedCategory}
            onSelectCategory={handleSelectCategory}
          />
        </div>
      )}

      {/* Discovery Grid */}
      <div className="mt-6">
        <BusinessGrid
          businesses={filteredBusinesses}
          isLoading={isLoadingCategory || isPending}
        />
      </div>
    </section>
  );
}

