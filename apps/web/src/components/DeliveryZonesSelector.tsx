'use client';

import React, { useId, useState } from 'react';
import { DELIVERY_PRESETS, normalizeZones, toggleZone } from './delivery-zones';

export function DeliveryZonesSelector({ value, onChange }: { value: string[]; onChange: (zones: string[]) => void }) {
  const id = useId();
  const [custom, setCustom] = useState('');
  const selected = normalizeZones(value);
  const add = () => { if (custom.trim()) { onChange(normalizeZones([...value, custom])); setCustom(''); } };
  return <fieldset className="rounded-xl bg-carbon border border-slateVeil p-4 space-y-3">
    <legend className="text-sm text-luminous px-2">Zonas de entrega</legend>
    <div className="flex flex-wrap gap-2">{DELIVERY_PRESETS.map((zone) => <button key={zone} type="button"
      aria-pressed={selected.includes(zone)} onClick={() => onChange(toggleZone(value, zone))}
      className={`rounded-full border px-3 py-2 text-sm ${selected.includes(zone) ? 'border-electricCyan text-electricCyan bg-electricCyan/10' : 'border-slateVeil text-mist'}`}>{zone}</button>)}</div>
    <label htmlFor={id} className="block text-sm text-mist">Agregar otra zona</label>
    <div className="flex gap-2">
      <input id={id} value={custom} onChange={(event) => setCustom(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(); } }}
        className="min-w-0 flex-1 bg-abyss border border-slateVeil rounded-lg p-2 text-luminous" />
      <button type="button" onClick={add} disabled={!custom.trim()} className="text-electricCyan disabled:opacity-40">Agregar</button>
    </div>
    <ul className="flex flex-wrap gap-2" aria-label="Zonas seleccionadas">{selected.map((zone) => <li key={zone}>
      <button type="button" aria-label={`Quitar zona ${zone}`} onClick={() => onChange(selected.filter((item) => item !== zone))}
        className="rounded-lg bg-slateVeil px-3 py-1 text-sm text-luminous">{zone} ×</button>
    </li>)}</ul>
  </fieldset>;
}
