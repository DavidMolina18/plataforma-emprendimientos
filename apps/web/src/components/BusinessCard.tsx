'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Store } from 'lucide-react';
import type { Business } from '../types/business';

interface BusinessCardProps {
  business: Business;
}

export function BusinessCard({ business }: BusinessCardProps) {
  const categoryName = business.category?.name ?? 'Emprendimiento';
  const displayImage = business.logo_image || business.cover_image;

  return (
    <Link
      href={`/emprendimientos/${business.slug}`}
      className="block outline-none focus-visible:ring-2 focus-visible:ring-electricCyan rounded-xl"
    >
      <motion.div
        whileHover={{ scale: 1.035, y: -4 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        className="group relative aspect-[3/4] rounded-xl overflow-hidden border border-carbon hover:border-electricCyan bg-carbon transition-colors duration-300 shadow-lg shadow-black/40 hover:shadow-[0_0_30px_rgba(51,221,255,0.18)]"
      >
        {/* Background / Logo Image */}
        {displayImage ? (
          <Image
            src={displayImage}
            alt={business.name}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
            className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-carbon to-abyss p-4 text-center">
            <div className="w-14 h-14 rounded-full bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse mb-2 group-hover:border-electricCyan/50 transition-colors">
              <Store className="w-7 h-7" />
            </div>
            <span className="text-mist text-xs font-medium tracking-wider uppercase">
              {business.name.slice(0, 2)}
            </span>
          </div>
        )}

        {/* Gradual dark bottom overlay */}
        <div className="absolute inset-x-0 bottom-0 p-4 pt-16 bg-gradient-to-t from-carbon via-carbon/90 to-transparent flex flex-col justify-end">
          {/* Category Badge in #02d6e8 */}
          <div className="mb-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium tracking-wide bg-[#02d6e8]/10 text-[#02d6e8] border border-[#02d6e8]/30 backdrop-blur-md">
              {categoryName}
            </span>
          </div>

          {/* Business Name */}
          <h3 className="text-luminous font-semibold text-base sm:text-lg leading-tight line-clamp-1 group-hover:text-electricCyan transition-colors">
            {business.name}
          </h3>

          {/* Tagline / Eslogan */}
          {business.tagline && (
            <p className="text-mist text-xs sm:text-sm line-clamp-2 mt-1 leading-snug font-normal">
              {business.tagline}
            </p>
          )}
        </div>
      </motion.div>
    </Link>
  );
}

