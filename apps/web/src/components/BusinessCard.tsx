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
      className="relative flex h-full min-w-0 flex-col"
    >
      <div className="relative">
        <Link
          href={`/emprendimientos/${business.slug}`}
          aria-label={business.name}
          className="group block min-w-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-electricCyan"
        >
          <div className="relative aspect-[3/4] rounded-xl overflow-hidden border border-carbon bg-carbon transition-all duration-300 shadow-lg shadow-black/40 group-hover:border-electricCyan/50 group-focus-visible:border-electricCyan/50 group-hover:shadow-[0_0_20px_rgba(51,221,255,0.12)] group-focus-visible:shadow-[0_0_20px_rgba(51,221,255,0.12)]">
            <div className="absolute inset-x-0 top-14 z-10">
              <DropBadge business={business} />
            </div>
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
        </Link>
        <div className="absolute left-3 top-3 z-10 max-w-[calc(100%-5rem)]">
          <BusinessHoursBadge business={business} compact />
        </div>
        <div className="absolute right-3 top-3 z-10">
          <BookmarkButton businessId={business.id} businessName={business.name} />
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col pt-3">
        <Link href={`/emprendimientos/${business.slug}`} className="min-w-0 rounded outline-none focus-visible:ring-2 focus-visible:ring-electricCyan">
          <div className="mb-2 flex h-4 min-w-0 items-center gap-1">
            <span className="truncate text-xs font-medium text-cyan-400/90">
              {categoryName}
            </span>
            {distance && <span className="shrink-0 text-xs font-medium text-electricCyan">{distance}</span>}
          </div>

          {/* Business Name */}
          <h3 className="min-w-0 truncate text-luminous font-bold text-base sm:text-lg leading-tight">
            {business.name}
          </h3>

          {/* Tagline */}
          <p className="mt-1 min-h-[2.5rem] line-clamp-2 text-sm leading-5 text-zinc-400">
            {business.tagline}
          </p>
        </Link>
        <div className="mt-auto pt-3 flex items-center gap-2 min-h-[3rem]">
          {business.whatsapp && /^\+?[1-9]\d{6,14}$/.test(business.whatsapp.replace(/[\s()-]/g, '')) &&
            <WhatsAppButton businessId={business.id} businessName={business.name} whatsapp={business.whatsapp}
              source="card" label="WhatsApp" className="min-w-0 flex-1 justify-center !gap-1 whitespace-nowrap !px-2 !py-2 !text-xs sm:!text-sm" />}
          <DirectionsMenu destination={business} businessId={business.id} source="card" compact />
        </div>
      </div>
    </motion.div>
  );
}
