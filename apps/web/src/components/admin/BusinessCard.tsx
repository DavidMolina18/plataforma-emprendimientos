'use client';

import React, { useState } from 'react';
import type { AdminBusiness, ModerationDecision } from '../../types/business';
import { displayDate, displayModality, safeImageUrl, statusLabels } from './moderation';

export function BusinessImage({ src, alt, className }: { src: string | null; alt: string; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const safe = safeImageUrl(src);
  if (!safe || failed === safe) return <div className={`${className} flex items-center justify-center bg-slateVeil text-sm text-mist`} role="img" aria-label={`${alt}: imagen no disponible`}>Sin imagen</div>;
  return <img src={safe} alt={alt} className={`${className} object-cover`} onError={() => setFailed(safe)} loading="lazy" referrerPolicy="no-referrer" />;
}

export const adminButton = 'rounded-xl px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-electricCyan disabled:cursor-not-allowed disabled:opacity-50';

export function DecisionButtons({ business, pending, onDecision }: {
  business: AdminBusiness; pending: boolean; onDecision: (decision: ModerationDecision) => void;
}) {
  return <div className="flex flex-wrap gap-2">
    {business.status !== 'APPROVED' && <button className={`${adminButton} bg-electricCyan text-deepInk font-bold hover:bg-cyan-200`} disabled={pending} onClick={() => onDecision('APPROVED')}>Aprobar</button>}
    {business.status !== 'REJECTED' && <button className={`${adminButton} border border-red-500/50 text-red-400 hover:bg-red-500/10`} disabled={pending} onClick={() => onDecision('REJECTED')}>Rechazar</button>}
    {pending && <span role="status" className="self-center text-sm text-mist">Guardando…</span>}
  </div>;
}

export function BusinessCard({ business, pending, onDetails, onDecision }: {
  business: AdminBusiness; pending: boolean; onDetails: () => void; onDecision: (decision: ModerationDecision) => void;
}) {
  return <article className="overflow-hidden rounded-2xl border border-slateVeil/40 bg-carbon shadow-lg">
    <BusinessImage src={business.cover_image} alt={`Portada de ${business.name}`} className="aspect-video w-full" />
    <div className="space-y-4 p-5">
      <div className="flex items-start gap-3">
        <BusinessImage src={business.logo_image} alt={`Logo de ${business.name}`} className="h-14 w-14 shrink-0 rounded-xl" />
        <div className="min-w-0"><h2 className="break-words text-xl font-semibold text-luminous">{business.name}</h2><p className="break-words text-sm text-mist">{business.tagline || 'Sin descripción breve'}</p></div>
      </div>
      <p className="text-sm text-tealPulse">{business.category?.name || 'Categoría no disponible'}</p>
      <p className="inline-block rounded-full bg-slateVeil px-3 py-1 text-xs text-luminous">{business.status ? statusLabels[business.status] : 'Estado no disponible'}</p>
      <dl className="space-y-2 break-words text-sm text-mist">
        <div><dt className="font-medium text-luminous">Propietario</dt><dd>{business.owner?.name || `ID: ${business.owner_id}`}</dd><dd>{business.owner?.email || 'Correo no disponible'}</dd></div>
        <div><dt className="sr-only">Fecha de registro</dt><dd>{displayDate(business.created_at)}</dd></div>
        <div><dt className="sr-only">Modalidad estimada</dt><dd>{displayModality(business.address)}</dd></div>
      </dl>
      <button className={`${adminButton} w-full bg-slateVeil text-luminous hover:bg-white/20`} onClick={onDetails}>Ver detalles<span className="sr-only"> de {business.name}</span></button>
      <DecisionButtons business={business} pending={pending} onDecision={onDecision} />
    </div>
  </article>;
}
