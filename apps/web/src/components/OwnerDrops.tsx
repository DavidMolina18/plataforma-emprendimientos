'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Business } from '../types/business';
import { activeDrop, remainingDropTime } from '../lib/business-drops';
import { useDropClock } from '../lib/use-drop-clock';
import { createOwnerDropsController, dropInputSchema, type OwnerDropsState } from './owner-drops';

export function OwnerDrops({ business, token }: { business: Business; token: string }) {
  return <OwnerDropsSession key={JSON.stringify([business.id, token, business.status])} business={business} token={token} />;
}

function OwnerDropsSession({ business, token }: { business: Business; token: string }) {
  const controller = useRef<ReturnType<typeof createOwnerDropsController> | null>(null);
  const [state, setState] = useState<OwnerDropsState>({ drop: null, known: false, loading: business.status === 'APPROVED', busy: false, error: null });
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationHours, setDurationHours] = useState<24 | 48>(24);
  const [validation, setValidation] = useState<string | null>(null);
  const now = useDropClock([{ active_drop: state.drop }]);
  const drop = activeDrop({ active_drop: state.drop }, now);
  const approved = business.status === 'APPROVED';
  useEffect(() => {
    const current = createOwnerDropsController(business.id, token, approved, setState, undefined,
      () => window.dispatchEvent(new Event('business-drops-changed')));
    controller.current = current;
    void current.refresh();
    const refresh = () => { void current.refresh(); };
    const visible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', visible);
    return () => {
      current.dispose();
      if (controller.current === current) controller.current = null;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [business.id, token, approved]);
  const field = 'mt-1 w-full rounded-xl border border-slateVeil bg-abyss p-3 text-luminous focus-visible:outline focus-visible:outline-electricCyan';
  return <section aria-labelledby="owner-drops-title" className="rounded-2xl border border-electricCyan/50 bg-carbon p-6 shadow-[0_0_24px_rgba(51,221,255,0.08)]">
    <h2 id="owner-drops-title" className="text-xl font-bold text-electricCyan">Lanzar Drop Efímero</h2>
    <p className="mt-2 text-sm text-mist">Destaca una novedad durante 24 o 48 horas. Al lanzar uno nuevo, reemplazas el anterior.</p>
    <div className="my-4 rounded-xl border border-slateVeil p-4">
      {state.loading && !state.known ? <p role="status" className="text-mist">Consultando Drop actual...</p>
        : drop && now !== null ? <div className="space-y-2">
          <p className="text-xs font-bold text-electricCyan">DROP ACTIVO</p>
          <p className="break-words font-semibold">{drop.title}</p>
          {drop.description && <p className="whitespace-pre-wrap break-words text-sm text-mist">{drop.description}</p>}
          <p className="text-sm text-tealPulse">Tiempo restante: {remainingDropTime(drop.expires_at, now)}</p>
          <button type="button" disabled={state.busy} onClick={() => void controller.current?.end()}
            className="rounded-lg border border-electricCyan px-4 py-2 text-electricCyan focus-visible:outline focus-visible:outline-electricCyan disabled:opacity-50">Finalizar ahora</button>
        </div> : state.known ? <p className="text-mist">No tienes un Drop activo.</p>
          : <p className="text-mist">{approved ? 'No se pudo confirmar el estado actual.' : 'El estado previo no está disponible hasta que tu emprendimiento sea aprobado. Los Drops no se muestran públicamente antes de la aprobación.'}</p>}
      {approved && <button type="button" disabled={state.busy || state.loading} onClick={() => void controller.current?.refresh()}
        className="mt-3 rounded text-sm text-electricCyan underline focus-visible:outline focus-visible:outline-electricCyan disabled:opacity-50">Actualizar estado</button>}
    </div>
    <form aria-label="Lanzar Drop Efímero" aria-busy={state.busy} onSubmit={(event) => {
      event.preventDefault();
      const parsed = dropInputSchema.safeParse({ title, description, durationHours });
      if (!parsed.success) { setValidation('Escribe un título de 4 a 90 caracteres y una descripción de hasta 240 caracteres.'); return; }
      setValidation(null);
      void controller.current?.create(parsed.data);
    }} className="space-y-4">
      <fieldset disabled={state.busy} className="space-y-4">
        <label className="block text-sm text-mist">Título
          <input required minLength={4} maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} className={field} />
        </label>
        <label className="block text-sm text-mist">Descripción (opcional)
          <textarea maxLength={240} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className={field} />
        </label>
        <label className="block text-sm text-mist">Duración
          <select value={durationHours} onChange={(event) => setDurationHours(event.target.value === '48' ? 48 : 24)} className={field}>
            <option value={24}>24 horas</option><option value={48}>48 horas</option>
          </select>
        </label>
        <button type="submit" className="rounded-xl bg-electricCyan px-5 py-3 font-bold text-deepInk focus-visible:outline focus-visible:outline-offset-2 focus-visible:outline-electricCyan disabled:opacity-50">
          {state.busy ? 'Guardando...' : drop ? 'Reemplazar Drop' : 'Lanzar Drop'}
        </button>
      </fieldset>
      {(validation || state.error) && <p role="alert" className="text-sm text-amber-300">{validation || state.error}</p>}
      {state.busy && <p role="status" className="text-sm text-mist">Actualizando tu Drop...</p>}
    </form>
  </section>;
}
