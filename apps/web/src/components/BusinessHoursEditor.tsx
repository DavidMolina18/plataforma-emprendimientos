'use client';

import React, { useEffect, useRef, useSyncExternalStore } from 'react';
import type { Business } from '../types/business';
import { evaluateBusinessHours, weekDays, type OpeningHours, type HoursSlot } from '../lib/business-hours';
import { createHoursEditor, copyMonday, editHoursDay, type HoursEditorState } from './business-hours-editor';
import { useOwnerSession } from './owner-session';

const labels = evaluateBusinessHours(null, new Date(0)).weekly;
export function HoursEditorFields({ state, onChange }: { state: HoursEditorState; onChange(hours: OpeningHours): void }) {
  return <fieldset disabled={state.busy || state.needsRefresh} className="space-y-4 disabled:opacity-50">
    {weekDays.map((day, index) => {
      const slots = state.draft?.[day] ?? [];
      const change = (next: HoursSlot[]) => onChange(editHoursDay(state.draft, day, next));
      return <div key={day} className="rounded-xl border border-white/10 p-3">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={slots.length > 0}
            onChange={(event) => change(event.target.checked ? [{ open: '', close: '' }] : [])} />
          {labels[index].label} · {slots.length ? 'Abierto' : 'Cerrado'}
        </label>
        {slots.map((slot, slotIndex) => <div key={slotIndex} className="mt-2 flex flex-wrap items-center gap-2">
          {(['open', 'close'] as const).map((field) => <label key={field} className="text-sm">
            {field === 'open' ? 'Apertura' : 'Cierre'}
            <input type="time" required value={slot[field]}
              aria-label={`${labels[index].label} ${field === 'open' ? 'apertura' : 'cierre'} ${slotIndex + 1}`}
              className="ml-2 rounded border border-white/10 bg-carbon p-2"
              onChange={(event) => change(slots.map((value, i) => i === slotIndex ? { ...value, [field]: event.target.value } : value))} />
          </label>)}
          <button type="button" onClick={() => change(slots.filter((_, i) => i !== slotIndex))}>Quitar franja</button>
        </div>)}
        {slots.length > 0 && slots.length < 2 && <button type="button" className="mt-2 text-sm text-electricCyan"
          onClick={() => change([...slots, { open: '', close: '' }])}>Añadir franja</button>}
      </div>;
    })}
    <button type="button" onClick={() => onChange(copyMonday(state.draft))}>Copiar lunes a martes–viernes</button>
  </fieldset>;
}

export function BusinessHoursEditor({ business, token, onConfirmed }: {
  business: Business; token: string; onConfirmed(id: string, token: string, hours: OpeningHours): void;
}) {
  const latest = useRef({ id: business.id, token, onConfirmed });
  latest.current = { id: business.id, token, onConfirmed };
  const session = useOwnerSession(business.id, token, () => createHoursEditor(business.id, token, business.opening_hours ?? null, (hours) => {
    if (latest.current.id === business.id && latest.current.token === token) latest.current.onConfirmed(business.id, token, hours);
  }));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  useEffect(() => { session.start(); return () => session.dispose(); }, [session]);
  return <section aria-label="Editar horario de atención" className="space-y-4 rounded-3xl border border-slateVeil bg-carbon p-6">
    <h2 className="text-xl font-bold">Horario de atención</h2>
    <p className="text-sm text-mist">Hora de Bogotá. El cierre puede ser al día siguiente. Los días desactivados permanecen cerrados.</p>
    {state.draft === null && <p className="text-sm text-mist">Sin horario publicado. Activa un día para configurarlo.</p>}
    <form onSubmit={(event) => { event.preventDefault(); void session.save(); }}>
      <HoursEditorFields state={state} onChange={(hours) => session.edit(hours)} />
      <div className="mt-4 flex flex-wrap gap-4">
        <button type="submit" disabled={state.busy || state.needsRefresh} className="rounded-xl bg-electricCyan px-4 py-2 text-deepInk disabled:opacity-40">{state.busy ? 'Procesando...' : 'Guardar horario'}</button>
        <button type="button" disabled={state.busy || state.needsRefresh} onClick={() => session.reset()}>Restablecer</button>
        <button type="button" disabled={state.busy || state.needsRefresh} onClick={() => session.edit(null)}>Quitar horario</button>
        <button type="button" disabled={state.busy} onClick={() => void session.refresh()}>Actualizar horario</button>
      </div>
    </form>
    {state.error && <p role="alert" className="text-sm text-red-300">{state.error}</p>}
    {state.notice && <p role="status" className="text-sm text-emerald-300">{state.notice}</p>}
    {state.needsRefresh && <p className="text-sm text-amber-300">Actualiza los datos antes de editar o guardar de nuevo.</p>}
  </section>;
}
