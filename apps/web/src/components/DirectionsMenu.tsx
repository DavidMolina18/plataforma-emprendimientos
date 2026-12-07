'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Navigation } from 'lucide-react';
import { businessDirections, type BusinessDestination, type DirectionsLinks } from '../lib/business-directions';
import { bindDirectionsDismissal } from './directions-dismissal';
import { trackTelemetry, type TelemetryEvent } from '../lib/telemetry';

type TrackingContext = { businessId?: string; source?: string; track?: (event: TelemetryEvent) => void };
export function DirectionsOptions({ links, id, close, businessId, source = 'web', track = trackTelemetry }:
  { links: DirectionsLinks; id: string; close(): void } & TrackingContext) {
  return <div id={id} role="group" aria-label="Abrir indicaciones" className="absolute left-0 top-full z-30 mt-2 min-w-40 rounded-xl border border-slateVeil bg-carbon p-1 text-sm text-luminous shadow-xl">
    {([['Google Maps', links.google, 'google_maps'], ['Waze', links.waze, 'waze']] as const).map(([label, href, provider]) =>
      <a key={label} href={href} target="_blank" rel="noopener noreferrer" onClick={(event) => {
        event.stopPropagation();
        if (businessId) track({ businessId, eventType: 'directions_click', source, metadata: { provider } });
        close();
      }} className="block rounded-lg px-4 py-3 hover:bg-slateVeil focus-visible:outline focus-visible:outline-electricCyan">{label}</a>)}
  </div>;
}

export function DirectionsMenu({ destination, ...tracking }: { destination: BusinessDestination } & TrackingContext) {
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
  return <div ref={root} className="relative inline-block">
    <button ref={trigger} type="button" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={(event) => {
        event.preventDefault(); event.stopPropagation(); setOpened(open ? null : signature);
      }}
      className="inline-flex items-center gap-2 rounded-full border border-electricCyan/50 bg-carbon px-3 py-2 text-sm text-electricCyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-electricCyan">
      <Navigation aria-hidden="true" className="h-4 w-4" />Ir ahora
    </button>
    {open && <DirectionsOptions id={id} links={links} close={() => setOpened(null)} {...tracking} />}
  </div>;
}
