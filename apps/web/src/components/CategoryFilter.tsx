'use client';

import { motion } from 'framer-motion';

export interface CategoryOption {
  id: string;
  name: string;
}

interface CategoryFilterProps {
  categories: CategoryOption[];
  selectedCategoryId: string | null;
  onSelectCategory: (id: string | null) => void;
}

export function CategoryFilter({
  categories,
  selectedCategoryId,
  onSelectCategory,
}: CategoryFilterProps) {
  const allCategories: CategoryOption[] = [
    { id: 'all', name: 'Todos' },
    ...categories,
  ];

  const isSelected = (id: string) => {
    if (id === 'all') return selectedCategoryId === null || selectedCategoryId === 'all';
    return selectedCategoryId === id;
  };

  return (
    <nav
      aria-label="Filtro de categorías"
      className="w-full flex items-center gap-2 sm:gap-3 overflow-x-auto pb-3 pt-1 no-scrollbar"
      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
    >
      {allCategories.map((category) => {
        const active = isSelected(category.id);

        return (
          <button
            key={category.id}
            type="button"
            onClick={() => onSelectCategory(category.id === 'all' ? null : category.id)}
            className={`relative px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electricCyan ${
              active
                ? 'text-deepInk font-semibold'
                : 'bg-slateVeil text-mist hover:text-luminous border border-slateVeil/80'
            }`}
          >
            {active && (
              <motion.div
                layoutId="activeCategory"
                className="absolute inset-0 bg-electricCyan rounded-full"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10">{category.name}</span>
          </button>
        );
      })}
    </nav>
  );
}

