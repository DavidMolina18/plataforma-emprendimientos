'use client';

import React from 'react';
import { evaluateBusinessHours, type BusinessHoursEvaluation, type HoursMetadata } from '../lib/business-hours';
import { useDropClock } from '../lib/use-drop-clock';

/** Pure presentation is also used by the clock-owning boundary below. */
export function HoursPill({ evaluation, compact = false }: { evaluation: BusinessHoursEvaluation; compact?: boolean }) {
  if (!evaluation.hasSchedule) return null;
  if (compact) return <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-carbon/70 px-2 py-1 text-xs font-medium text-luminous backdrop-blur-md">
    <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${evaluation.isOpen ? 'bg-emerald-400' : 'bg-zinc-400'}`} />
    {evaluation.isOpen ? 'Abierto' : 'Cerrado'}
  </span>;
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${
    evaluation.isOpen ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300' : 'border-white/10 bg-white/5 text-zinc-400'
  }`} title={evaluation.badgeText}>
    <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${evaluation.isOpen ? 'bg-emerald-400 motion-safe:animate-pulse' : 'bg-mist'}`} />
    {evaluation.badgeText}
  </span>;
}

export function BusinessHoursBadge({ business, compact = false }: { business: HoursMetadata; compact?: boolean }) {
  const now = useDropClock([]);
  if (now === null) return null;
  return <HoursPill evaluation={evaluateBusinessHours(business.opening_hours, new Date(now))} compact={compact} />;
}

export function BusinessWeeklyHours({ business }: { business: HoursMetadata }) {
  const now = useDropClock([]);
  // No server-time Date or host-zone highlight on the hydration render.
  if (now === null) return <p className="text-sm text-mist">Consultando horario...</p>;
  const evaluation = evaluateBusinessHours(business.opening_hours, new Date(now));
  return <WeeklyHoursDisplay evaluation={evaluation} />;
}

export function WeeklyHoursDisplay({ evaluation }: { evaluation: BusinessHoursEvaluation }) {
  return <section aria-label="Horario semanal" className="rounded-2xl border border-slateVeil bg-carbon p-5">
    <h2 className="mb-3 text-lg font-bold text-luminous">Horario de atención</h2>
    <p className="mb-3 text-xs text-mist">Hora de Colombia · Bogotá</p>
    {!evaluation.hasSchedule ? <p className="text-sm text-mist">Horario no disponible</p>
      : <dl className="space-y-2 text-sm">{evaluation.weekly.map((row) =>
        <div key={row.day} aria-current={row.isToday ? 'date' : undefined}
          className={`flex flex-wrap justify-between gap-2 rounded-lg px-3 py-2 ${row.isToday ? 'bg-emerald-500/10 font-semibold text-emerald-400' : 'text-mist'}`}>
          <dt>{row.label}{row.isToday ? ' · Hoy' : ''}</dt><dd>{row.text}</dd>
        </div>)}</dl>}
  </section>;
}
