'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Navigation } from 'lucide-react';
import { businessDirections, type BusinessDestination, type DirectionsLinks } from '../lib/business-directions';
import { bindDirectionsDismissal } from './directions-dismissal';
import { trackTelemetry, type TelemetryEvent } from '../lib/telemetry';

type TrackingContext = { businessId?: string; source?: string; track?: (event: TelemetryEvent) => void };
export function DirectionsOptions({ links, id, close, align = 'start', businessId, source = 'web', track = trackTelemetry }:
  { links: DirectionsLinks; id: string; close(): void; align?: 'start' | 'end' } & TrackingContext) {
  return <div id={id} role="group" aria-label="Abrir indicaciones" className={`absolute ${align === 'end' ? 'right-0' : 'left-0'} top-full z-30 mt-2 min-w-40 rounded-xl border border-slateVeil bg-carbon p-1 text-sm text-luminous shadow-xl`}>
    {([['Google Maps', links.google, 'google_maps'], ['Waze', links.waze, 'waze']] as const).map(([label, href, provider]) =>
      <a key={label} href={href} target="_blank" rel="noopener noreferrer" onClick={(event) => {
        event.stopPropagation();
        if (businessId) track({ businessId, eventType: 'directions_click', source, metadata: { provider } });
        close();
      }} className="block rounded-lg px-4 py-3 hover:bg-slateVeil focus-visible:outline focus-visible:outline-electricCyan">{label}</a>)}
  </div>;
}

export function DirectionsMenu({ destination, compact = false, ...tracking }: { destination: BusinessDestination; compact?: boolean } & TrackingContext) {
  const links = businessDirections(destination);
  const signature = links ? JSON.stringify(links) : '';
  const [opened, setOpened] = useState<string | null>(null);
  const open = Boolean(signature && opened === signature);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (restore: boolean) => {
      setOpened(null);
      if (restore) trigger.current?.focus({ preventScroll: true });
    };
    const unbind = bindDirectionsDismissal(document, {
      contains: (target) => target instanceof Node && Boolean(root.current?.contains(target)), close,
    });
    root.current?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
    return unbind;
  }, [open]);
  if (!links) return null;
  return <div ref={root} className={`relative inline-block${compact ? ' shrink-0' : ''}`}>
    <button ref={trigger} type="button" aria-label="Ir ahora" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={(event) => {
        event.preventDefault(); event.stopPropagation(); setOpened(open ? null : signature);
      }}
      className={`inline-flex items-center rounded-full border border-electricCyan/50 bg-carbon py-2 text-sm text-electricCyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-electricCyan ${compact ? 'justify-center whitespace-nowrap px-2' : 'gap-2 px-3'}`}>
      <Navigation aria-hidden="true" className="h-4 w-4" />{!compact && 'Ir ahora'}
    </button>
    {open && <DirectionsOptions id={id} links={links} close={() => setOpened(null)} align={compact ? 'end' : 'start'} {...tracking} />}
  </div>;
}
