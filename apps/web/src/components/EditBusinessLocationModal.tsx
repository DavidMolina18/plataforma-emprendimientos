'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Business } from '../types/business';
import { updateBusinessLocation } from '../lib/api';
import { BusinessLocationFields } from './BusinessLocationFields';
import { createLocationSaveScope, locationDraft, locationPayload } from './business-location';

type Props = { business: Business; token: string; onClose: () => void; onUpdated: (business: Business) => void };

/** Mount only while open; keyed identity also resets unsaved state on persisted/business/session changes. */
export function EditBusinessLocationModal(props: Props) {
  return <LocationDialog key={JSON.stringify([props.token, props.business.id, props.business.updated_at,
    props.business.modality, props.business.latitude, props.business.longitude, props.business.address, props.business.delivery_zones])} {...props} />;
}

function LocationDialog({ business, token, onClose, onUpdated }: Props) {
  const title = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => locationDraft(business));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scope = useRef<ReturnType<typeof createLocationSaveScope> | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const reduced = useReducedMotion();

  useEffect(() => {
    const session = createLocationSaveScope();
    scope.current = session;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(dialog.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
    ) ?? []).filter((element) => element.getClientRects().length > 0);
    const focusInside = () => (focusable()[0] ?? dialog.current)?.focus();
    focusInside();
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key === 'Tab') {
        const elements = focusable();
        const first = elements[0];
        const last = elements.at(-1);
        if (!first) { event.preventDefault(); dialog.current?.focus(); return; }
        if (event.shiftKey && (document.activeElement === first || !dialog.current?.contains(document.activeElement))) {
          event.preventDefault(); last?.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.current?.contains(document.activeElement))) {
          event.preventDefault(); first.focus();
        }
      }
    };
    const focusin = (event: FocusEvent) => {
      if (event.target instanceof Node && !dialog.current?.contains(event.target)) focusInside();
    };
    document.addEventListener('keydown', keydown);
    document.addEventListener('focusin', focusin);
    return () => {
      session.dispose();
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('focusin', focusin);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-abyss/85 backdrop-blur-md"
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.div ref={dialog} role="dialog" aria-modal="true" aria-labelledby={title} tabIndex={-1}
      initial={reduced ? false : { opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.2 }}
      className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-carbon border border-slateVeil p-6 shadow-[0_0_60px_rgba(51,221,255,0.12)]">
      <div className="flex items-center justify-between gap-4 mb-5">
        <h2 id={title} className="text-xl font-bold text-luminous">Editar ubicación</h2>
        <button type="button" onClick={onClose} aria-label="Cerrar editor de ubicación" className="p-2 text-mist">×</button>
      </div>
      <p className="text-sm text-mist mb-4">{business.name}: actualiza tu punto de atención y tus zonas de entrega.</p>
      <form onSubmit={async (event) => {
        event.preventDefault();
        const session = scope.current;
        if (!session || busy) return;
        setError(null);
        setBusy(true);
        try {
          await session.save((signal) => updateBusinessLocation(business.id, locationPayload(draft), token, signal), (updated) => {
            onUpdated(updated);
            onClose();
          });
        } catch (failure) {
          if (session.active) setError(failure instanceof Error ? failure.message : 'No fue posible guardar la ubicación.');
        } finally { if (session.active) setBusy(false); }
      }} className="space-y-5">
        <fieldset disabled={busy} className="space-y-4">
          <legend className="sr-only">Ubicación y entregas</legend>
          <BusinessLocationFields value={draft} onChange={setDraft} />
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-xl border border-slateVeil p-3 text-mist">Cancelar</button>
          <button type="submit" disabled={busy} className="rounded-xl bg-electricCyan p-3 text-deepInk font-bold disabled:opacity-50">{busy ? 'Guardando…' : 'Guardar ubicación'}</button>
        </div>
      </form>
    </motion.div>
  </div>;
}
