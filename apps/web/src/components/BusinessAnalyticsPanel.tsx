'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import type { AnalyticsDays, BusinessTelemetry, TelemetryDay } from '../lib/business-telemetry';
import { createPeriodController } from './business-telemetry';
import { useOwnerSession } from './owner-session';

const measures = [
  ['profile_views', 'Web', '#33ddff'], ['qr_scans', 'QR', '#02d6e8'],
  ['whatsapp_clicks', 'WhatsApp', '#a3e635'], ['directions_clicks', 'Indicaciones', '#c4b5fd'],
] as const;

export function PeriodMetrics({ data }: { data: BusinessTelemetry }) {
  const s = data.summary;
  const cards = [
    ['Vistas totales', s.totalViews, `Web: ${s.totalViews - s.totalQrScans} · QR: ${s.totalQrScans}`],
    ['Clics en WhatsApp', s.totalWhatsappClicks, 'Intención de contacto, no conversaciones.'],
    ['Clics en indicaciones', s.totalDirectionsClicks, 'Google Maps y Waze.'],
    ['Conversión indicativa', `${s.conversionRate}%`, '(WhatsApp + indicaciones) / vistas. Puede superar el 100 %.'],
  ];
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
    {cards.map(([label, value, description]) => <article key={label} data-period-kpi className="rounded-2xl border border-slateVeil bg-carbon p-5">
      <h3 className="text-sm text-mist">{label}</h3>
      <p className="my-3 text-3xl font-bold text-electricCyan">{value}</p>
      <p className="text-xs text-mist">{description}</p>
    </article>)}
  </div>;
}

export function DayTooltip({ row }: { row: TelemetryDay }) {
  return <p role="status" className="rounded-lg bg-carbon p-3 text-sm text-luminous">
    <strong>{row.day}</strong>{measures.map(([key, label]) => <span key={key} className="ml-3">{label}: {row[key]}</span>)}
  </p>;
}

export function DayTarget({ row, x, width, select }: { row: TelemetryDay; x: number; width: number; select(): void }) {
  return <rect x={x} y={0} width={width} height={180} fill="transparent" tabIndex={0}
    role="button" aria-label={`${row.day}: ${measures.map(([key, label]) => `${label} ${row[key]}`).join(', ')}`}
    onFocus={select} onMouseEnter={select} onClick={select}
    onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); } }}
    className="focus:stroke-electricCyan focus:outline-none" />;
}

export function AnalyticsDayChart({ series }: { series: TelemetryDay[] }) {
  const [selected, setSelected] = useState<number | null>(null);
  if (!series.length) return <p className="text-mist">Todavía no hay datos para este período.</p>;
  const max = Math.max(1, ...series.flatMap((row) => measures.map(([key]) => row[key])));
  const width = 600 / series.length;
  return <div className="space-y-3">
    <p className="text-sm text-mist">Eventos por día (fecha de Bogotá). Selecciona un día con el puntero o el teclado.</p>
    <ul className="flex flex-wrap gap-4 text-sm">{measures.map(([key, label, color]) =>
      <li key={key} style={{ color }}>{label}</li>)}</ul>
    <svg viewBox="0 0 600 200" className="w-full rounded-xl border border-slateVeil bg-abyss" role="group" aria-label="Eventos diarios">
      <line x1="0" x2="600" y1="180" y2="180" stroke="#b7b8bd" />
      {measures.map(([key, , color]) => <polyline key={key} fill="none" stroke={color} strokeWidth="2"
        points={series.map((row, i) => `${(i + 0.5) * width},${180 - row[key] / max * 160}`).join(' ')} />)}
      {series.map((row, i) => <DayTarget key={`${row.day}-${i}`} row={row} x={i * width} width={width} select={() => setSelected(i)} />)}
    </svg>
    {selected !== null && series[selected] ? <DayTooltip row={series[selected]} />
      : <p className="text-sm text-mist">Los valores también están disponibles en la tabla.</p>}
    <details className="text-sm text-mist"><summary className="cursor-pointer text-electricCyan">Ver tabla diaria</summary>
      <div className="overflow-x-auto"><table className="mt-3 w-full text-left">
        <caption className="sr-only">Eventos diarios del período seleccionado</caption>
        <thead><tr><th scope="col">Fecha</th>{measures.map(([key, label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
        <tbody>{series.map((row, i) => <tr key={`${row.day}-${i}`}><th scope="row">{row.day}</th>
          {measures.map(([key]) => <td key={key}>{row[key]}</td>)}</tr>)}</tbody>
      </table></div>
    </details>
  </div>;
}

export function BusinessAnalyticsPanel({ businessId, token }: { businessId: string; token: string }) {
  const { getLogoutPhase } = useAuth();
  const controller = useOwnerSession(businessId, token, () => createPeriodController({
    businessId, token, allowed: () => getLogoutPhase() === 'idle',
  }), getLogoutPhase);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => { void controller.start(); return controller.dispose; }, [controller]);
  return <section aria-label="Analítica por período" aria-busy={state.loading} className="space-y-5 rounded-3xl border border-slateVeil bg-abyss p-5 sm:p-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Analítica de tu emprendimiento</h2>
      <label className="text-sm text-mist">Período
        <select value={state.days} onChange={(event) => void controller.select(Number(event.target.value) as AnalyticsDays)}
          className="ml-3 rounded-lg border border-slateVeil bg-carbon p-2 text-luminous">
          {[7, 30, 90].map((days) => <option key={days} value={days}>Últimos {days} días</option>)}
        </select>
      </label>
    </div>
    <p className="text-xs text-mist">Eventos totales, no visitantes únicos ni ventas verificadas.</p>
    {state.loading && <p role="status">Cargando métricas de {state.days} días...</p>}
    {state.error && <div><p role="alert" className="text-amber-300">{state.error}</p>
      <button type="button" onClick={() => void controller.refresh()} className="mt-2 text-electricCyan">Reintentar</button></div>}
    {state.data && <><PeriodMetrics data={state.data} /><AnalyticsDayChart key={state.days} series={state.data.series} /></>}
  </section>;
}
