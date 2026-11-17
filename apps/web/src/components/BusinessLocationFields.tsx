'use client';

import React from 'react';
import { DeliveryZonesSelector } from './DeliveryZonesSelector';
import { LocationPicker } from './LocationPicker';
import type { LocationDraft, Modality } from './business-location';

const modes: { value: Modality; label: string }[] = [
  { value: 'PHYSICAL', label: 'Físico' }, { value: 'HYBRID', label: 'Híbrido' }, { value: 'ONLINE', label: 'En línea' },
];

export function BusinessLocationFields({ value, onChange }: { value: LocationDraft; onChange: (draft: LocationDraft) => void }) {
  return <div className="space-y-4">
    <fieldset>
      <legend className="text-sm text-mist mb-2">Modalidad de atención</legend>
      <div className="grid grid-cols-3 gap-2">{modes.map((mode) => <button type="button" key={mode.value}
        aria-pressed={value.modality === mode.value} onClick={() => onChange({ ...value, modality: mode.value })}
        className={`rounded-xl border p-3 text-sm ${value.modality === mode.value ? 'border-electricCyan bg-electricCyan/10 text-electricCyan' : 'border-slateVeil bg-abyss text-mist'}`}>{mode.label}</button>)}</div>
    </fieldset>
    {value.modality !== 'ONLINE' && <LocationPicker value={value.location} onChange={(location) => onChange({ ...value, location })} />}
    {value.modality !== 'PHYSICAL' && <DeliveryZonesSelector value={value.zones} onChange={(zones) => onChange({ ...value, zones })} />}
  </div>;
}
