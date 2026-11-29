'use client';

import React, { useEffect, useState } from 'react';
import { activeDrop, remainingDropTime, type DropMetadata } from '../lib/business-drops';
import { useDropClock } from '../lib/use-drop-clock';
import { fetchOwnerDrop } from './owner-drops';

export function DropIndicator({ business, now, variant = 'badge' }: {
  business: DropMetadata; now: number | null; variant?: 'badge' | 'banner' | 'map';
}) {
  const drop = activeDrop(business, now);
  if (!drop || now === null) return null;
  return <div className={`rounded-xl border border-electricCyan/70 bg-carbon/95 p-3 text-electricCyan shadow-[0_0_18px_rgba(51,221,255,0.25)] ${variant === 'badge' ? 'absolute inset-x-2 top-2 z-10' : 'mb-4'}`}>
    <p className="text-xs font-bold tracking-widest">DROP ACTIVO</p>
    <p className={`font-semibold ${variant === 'badge' ? 'line-clamp-2 text-sm' : 'break-words text-lg'}`}>{drop.title}</p>
    {variant === 'banner' && drop.description && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-luminous">{drop.description}</p>}
    {variant !== 'badge' && <p className="mt-1 text-sm text-luminous">
      {variant === 'banner' ? 'Tiempo restante: ' : 'Termina en '}{remainingDropTime(drop.expires_at, now)}
    </p>}
  </div>;
}

export function DropBadge({ business, variant = 'badge', businessId }: {
  business: DropMetadata; variant?: 'badge' | 'banner' | 'map'; businessId?: string;
}) {
  const [current, setCurrent] = useState(business);
  useEffect(() => setCurrent(business), [business]);
  useEffect(() => {
    if (!businessId) return;
    let generation = 0;
    let abort: AbortController | undefined;
    const refresh = () => {
      const version = ++generation;
      abort?.abort();
      abort = new AbortController();
      void fetchOwnerDrop(businessId, abort.signal).then((drop) => {
        if (version === generation) setCurrent({ active_drop: drop });
      }).catch(() => { /* Retain known data on transient public-feed failures. */ });
    };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('business-drops-changed', refresh);
    document.addEventListener('visibilitychange', visible);
    refresh();
    return () => {
      generation++;
      abort?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('business-drops-changed', refresh);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [businessId]);
  const now = useDropClock([current]);
  return <DropIndicator business={current} now={now} variant={variant} />;
}
