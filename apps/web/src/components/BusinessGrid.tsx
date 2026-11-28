'use client';

import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import type { CatalogBusiness } from '../types/business';
import { BusinessCard } from './BusinessCard';
import { BusinessSkeleton } from './BusinessSkeleton';

interface BusinessGridProps {
  businesses: CatalogBusiness[];
  isLoading?: boolean;
}

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      ease: 'easeOut',
    },
  },
  exit: {
    opacity: 0,
    y: -10,
    transition: {
      duration: 0.2,
    },
  },
};

export function BusinessGrid({ businesses, isLoading = false }: BusinessGridProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6">
        {Array.from({ length: 10 }).map((_, index) => (
          <BusinessSkeleton key={`skeleton-${index}`} />
        ))}
      </div>
    );
  }

  if (businesses.length === 0) {
    return (
      <div className="py-20 px-4 text-center rounded-2xl border border-slateVeil/40 bg-carbon/30 backdrop-blur-sm max-w-xl mx-auto my-8">
        <div className="w-12 h-12 rounded-full bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse mx-auto mb-4">
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="text-luminous text-lg font-semibold">
          No se encontraron emprendimientos
        </h3>
        <p className="text-mist text-sm mt-1.5 leading-relaxed">
          Intenta ajustar los filtros de categoría o términos de búsqueda para explorar más proyectos locales.
        </p>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={businesses.map((b) => b.id).join(',')}
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        exit="hidden"
        className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6"
      >
        {businesses.map((business) => (
          <motion.div key={business.id} variants={itemVariants} layout>
            <BusinessCard business={business} />
          </motion.div>
        ))}
      </motion.div>
    </AnimatePresence>
  );
}
