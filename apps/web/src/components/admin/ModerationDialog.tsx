'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { AdminBusiness, ModerationDecision } from '../../types/business';
import { adminButton, BusinessImage, DecisionButtons } from './BusinessCard';
import { displayDate, displayModality, safeImageUrl, statusLabels } from './moderation';

export function ModerationDialog({ business, mode, pending, error, onClose, onDecision, onCancelReject }: {
  business: AdminBusiness; mode: 'details' | 'reject'; pending: boolean; error: string;
  onClose: () => void; onDecision: (decision: ModerationDecision) => void; onCancelReject: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [closing, setClosing] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    closeButton.current?.focus();
    return () => {
      element?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else document.getElementById('admin-active-tab')?.focus();
    };
  }, []);
  useEffect(() => { closeButton.current?.focus(); }, [mode]);

  const instagram = safeImageUrl(business.instagram_url ?? null);
  const whatsapp = business.whatsapp.replace(/\D/g, '');
  return <motion.dialog ref={dialog} aria-labelledby={titleId} aria-describedby={mode === 'reject' ? descriptionId : undefined}
    initial={reduced ? false : { opacity: 0, y: 28, scale: 0.96 }}
    animate={closing ? { opacity: 0, y: reduced ? 0 : 16, scale: reduced ? 1 : 0.98 } : { opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: reduced ? 0 : 0.24, ease: 'easeOut' }}
    onAnimationComplete={() => { if (closing) onClose(); }}
    onCancel={(event) => { event.preventDefault(); if (!pending) setClosing(true); }}
    className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-slateVeil/40 bg-carbon p-6 text-luminous shadow-2xl backdrop:bg-canvas/90">
    <div className="mb-5 flex items-start justify-between gap-4">
      <h2 id={titleId} className="break-words text-2xl font-semibold">{mode === 'reject' ? 'Confirmar rechazo' : business.name}</h2>
      <button ref={closeButton} type="button" disabled={pending || closing} onClick={() => setClosing(true)} className={`${adminButton} bg-slateVeil`}>Cerrar</button>
    </div>
    {mode === 'reject' ? <>
      <p id={descriptionId} className="mb-6 text-amber-200">¿Deseas rechazar el emprendimiento «{business.name}»? Dejará de estar visible en el catálogo público.</p>
      <div className="flex flex-wrap gap-3">
        <button disabled={pending || closing} onClick={onCancelReject} className={`${adminButton} bg-slateVeil`}>Cancelar</button>
        <button disabled={pending || closing} onClick={() => onDecision('REJECTED')} className={`${adminButton} border border-red-500/50 text-red-400 hover:bg-red-500/10`}>{pending ? 'Guardando…' : 'Confirmar rechazo'}</button>
      </div>
    </> : <div className="space-y-6">
      <BusinessImage src={business.cover_image} alt={`Portada de ${business.name}`} className="max-h-72 w-full rounded-xl" />
      <BusinessImage src={business.logo_image} alt={`Logo de ${business.name}`} className="h-24 w-24 rounded-xl" />
      <p className="break-words text-mist">{business.tagline || 'Sin descripción breve'}</p>
      <dl className="grid gap-4 break-words text-sm sm:grid-cols-2">
        {[
          ['Estado', business.status ? statusLabels[business.status] : 'No disponible'],
          ['Categoría', business.category?.name || 'No disponible'],
          ['Propietario', business.owner?.name || `ID: ${business.owner_id}`],
          ['Correo', business.owner?.email || 'No disponible'],
          ['ID del propietario', business.owner_id], ['Identificador público', business.slug],
          ['Registro', displayDate(business.created_at)], ['Actualización', displayDate(business.updated_at)],
          ['Dirección', business.address || 'No especificada'], ['Modalidad estimada', displayModality(business.address)],
          ['WhatsApp', business.whatsapp || 'No disponible'], ['Visitas', String(business.views_count ?? 0)],
        ].map(([label, value]) => <div key={label}><dt className="font-semibold text-electricCyan">{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <section><h3 className="mb-2 text-lg font-semibold">Historia del emprendimiento</h3><p className="whitespace-pre-wrap break-words text-mist">{business.story || 'Sin historia disponible'}</p></section>
      <div className="flex flex-wrap gap-4 text-electricCyan underline">
        {whatsapp && <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer">Abrir WhatsApp (nueva pestaña)</a>}
        {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer">Ver enlace social (nueva pestaña)</a>}
      </div>
      <DecisionButtons business={business} pending={pending || closing} onDecision={onDecision} />
    </div>}
    {error && <p role="alert" className="mt-4 text-red-200">{error}</p>}
  </motion.dialog>;
}
