import * as React from 'react';

export function AuthLoading({ mobile = false }: { mobile?: boolean }) {
  return (
    <div role="status" aria-live="polite" className={mobile ? 'space-y-2.5' : 'grid w-full grid-cols-[0.85fr_1.15fr] gap-2'}>
      <span className="sr-only">Cargando sesión…</span>
      {mobile && <div aria-hidden="true" className="h-14 rounded-lg bg-slateVeil/40 motion-safe:animate-pulse" />}
      <div aria-hidden="true" className="h-10 rounded-lg bg-slateVeil/40 motion-safe:animate-pulse" />
      <div aria-hidden="true" className="h-10 rounded-lg bg-slateVeil/40 motion-safe:animate-pulse" />
    </div>
  );
}
