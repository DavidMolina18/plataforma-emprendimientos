'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createQrKitController, QR_CTA, renderPrintableCard } from '../lib/business-qr';

type QrBusiness = { id: string; name: string; slug: string; logo_image: string | null };

export function BusinessQrKit({ business }: { business: QrBusiness }) {
  return <QrSession key={JSON.stringify([business.id, business.slug, business.name, business.logo_image])} business={business} />;
}

function QrSession({ business }: { business: QrBusiness }) {
  const [controller] = useState(() => createQrKitController({
    build: () => renderPrintableCard({ origin: window.location.origin, slug: business.slug, name: business.name, logo: business.logo_image }),
    write: (target) => navigator.clipboard.writeText(target),
    download: (card) => {
      const link = document.createElement('a');
      link.href = card.image;
      link.download = card.filename;
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); }
    },
  }));
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => { void controller.start(); return controller.dispose; }, [controller]);
  return <section aria-label="Kit QR para tu espacio físico" aria-busy={state.loading}
    className="space-y-5 rounded-3xl border border-electricCyan/30 bg-carbon p-5 sm:p-8">
    <h2 className="text-xl font-bold">Tu tarjeta QR</h2>
    <p className="text-sm text-mist">{QR_CTA}. Descarga la tarjeta completa de 1024 × 1024 píxeles para imprimir.</p>
    {state.loading && <p role="status">Generando tarjeta QR...</p>}
    {state.card && <div className="grid gap-5 md:grid-cols-2 md:items-center">
      <img src={state.card.image} alt={`Tarjeta QR de ${business.name}: ${QR_CTA}`} width={1024} height={1024}
        className="mx-auto aspect-square w-full max-w-sm rounded-xl border border-slateVeil" />
      <div className="space-y-4">
        <label className="block text-sm text-mist">Enlace con seguimiento QR
          <input readOnly value={state.card.target} onFocus={(event) => event.currentTarget.select()}
            className="mt-2 w-full rounded-lg border border-slateVeil bg-abyss p-3 text-luminous" />
        </label>
        <p className="text-xs text-mist">Imprime sin recortar el margen blanco. Comprueba el escaneo antes de distribuir.</p>
      </div>
    </div>}
    <div className="flex flex-wrap gap-3">
      <button type="button" disabled={!state.card || state.loading || state.busy} onClick={() => controller.download()}
        className="rounded-xl bg-electricCyan px-4 py-3 font-semibold text-deepInk disabled:opacity-40">Descargar PNG</button>
      <button type="button" disabled={!state.card || state.loading || state.busy} onClick={() => void controller.copy()}
        className="rounded-xl border border-slateVeil px-4 py-3 text-luminous disabled:opacity-40">Copiar enlace QR</button>
      {!state.loading && !state.card && <button type="button" onClick={() => void controller.start()}
        className="rounded-xl border border-electricCyan px-4 py-3 text-electricCyan">Reintentar</button>}
    </div>
    {state.error && <p role="alert" className="text-amber-300">{state.error}</p>}
    {state.notice && <p role="status" className="text-tealPulse">{state.notice}</p>}
  </section>;
}
