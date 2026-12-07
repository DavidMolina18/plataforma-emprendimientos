'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Store } from 'lucide-react';
import type { CatalogBusiness } from '../types/business';
import { formatDistance } from '../lib/formatDistance';
import { DropBadge } from './DropBadge';
import { BookmarkButton } from './BookmarkButton';
import { DirectionsMenu } from './DirectionsMenu';
import { WhatsAppButton } from './WhatsAppButton';
import { BusinessHoursBadge } from './BusinessHours';

interface BusinessCardProps {
  business: CatalogBusiness;
}

export function BusinessCard({ business }: BusinessCardProps) {
  const categoryName = business.category?.name ?? 'Emprendimiento';
  const displayImage = business.logo_image || business.cover_image;
  const distance = formatDistance(business.distance_meters);

  return (
    <motion.div
      whileHover={{ scale: 1.03, y: -4 }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className="relative min-w-0"
    >
      <Link
        href={`/emprendimientos/${business.slug}`}
        className="group block min-w-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
      >
        <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-carbon bg-carbon transition-all duration-300 shadow-lg shadow-black/40 group-hover:border-electricCyan/50 group-focus-visible:border-electricCyan/50 group-hover:shadow-[0_0_20px_rgba(51,221,255,0.12)] group-focus-visible:shadow-[0_0_20px_rgba(51,221,255,0.12)]">
          <DropBadge business={business} />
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
        </div>

        <div className="min-w-0 pt-3">
          {/* Category Badge */}
          <div className="mb-2 flex flex-wrap items-center gap-1">
            <span className="inline-flex max-w-full items-center px-2 py-0.5 rounded-full text-xs font-medium tracking-wide bg-tealPulse/10 text-tealPulse border border-tealPulse/30">
              {categoryName}
            </span>
            {distance && <span className="rounded-full border border-electricCyan/30 bg-electricCyan/10 px-2 py-0.5 text-xs font-medium text-electricCyan">{distance}</span>}
            <BusinessHoursBadge business={business} />
          </div>

          {/* Business Name */}
          <h3 className="min-w-0 truncate text-luminous font-bold text-base sm:text-lg leading-tight">
            {business.name}
          </h3>

          {/* Tagline */}
          {business.tagline && (
            <p className="text-mist text-xs sm:text-sm line-clamp-2 mt-1 leading-snug font-normal">
              {business.tagline}
            </p>
          )}
        </div>
      </Link>
      <div className="absolute right-2 top-2 z-10">
        <BookmarkButton businessId={business.id} businessName={business.name} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <DirectionsMenu destination={business} businessId={business.id} source="card" />
        {business.whatsapp && /^\+?[1-9]\d{6,14}$/.test(business.whatsapp.replace(/[\s()-]/g, '')) &&
          <WhatsAppButton businessId={business.id} businessName={business.name} whatsapp={business.whatsapp}
            source="card" label="WhatsApp" className="px-3 py-2 text-sm" />}
      </div>
    </motion.div>
  );
}
