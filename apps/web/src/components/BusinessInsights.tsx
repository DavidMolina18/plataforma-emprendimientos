'use client';

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Business, BusinessAnalytics } from '../types/business';
import { deleteGalleryImage, fetchBusinessAnalytics, fetchMyBusiness, OwnerApiError, uploadGalleryImage } from '../lib/api';
import { clickViewRatio, OwnerGallerySession } from './owner-gallery';
import { GalleryImage } from './ProductGallery';
import { galleryDescription } from './product-gallery';

export function AnalyticsMetrics({ data, fallbackViews }: { data: BusinessAnalytics | null; fallbackViews: number | null }) {
  const metrics = [
    ['Vistas del perfil', data?.views_count ?? fallbackViews ?? '—', 'Vistas totales, no visitantes únicos.'],
    ['Clics en WhatsApp', data?.total_whatsapp_clicks ?? '—', 'Eventos totales, no personas únicas.'],
    ['Conversión indicativa (clics/vistas)', clickViewRatio(data), data?.views_count === 0
      ? 'Sin vistas no se puede calcular esta proporción.' : 'Clics divididos por vistas; puede superar el 100 %.'],
  ];
  return <div className="grid gap-4 sm:grid-cols-3">
    {metrics.map(([label, value, explanation]) => <div key={label} className="rounded-2xl border border-slateVeil bg-carbon p-5">
      <h3 className="text-sm text-mist">{label}</h3>
      <p className="my-3 text-3xl font-bold text-electricCyan">{value}</p>
      <p className="text-xs text-mist">{explanation}</p>
    </div>)}
  </div>;
}

export function BusinessInsights({ business, token }: { business: Business; token: string }) {
  const [session] = useState(() => new OwnerGallerySession({
    read: async (signal) => {
      const owned = await fetchMyBusiness(token, signal);
      if (owned?.id !== business.id) throw new OwnerApiError(409, 'El emprendimiento activo cambió. Recarga el panel.');
      return fetchBusinessAnalytics(token, signal);
    },
    upload: (file, caption, signal) => uploadGalleryImage(business.id, file, caption, token, signal),
    remove: (id, signal) => deleteGalleryImage(business.id, id, token, signal),
    stillOwnsBusiness: async (signal) => (await fetchMyBusiness(token, signal))?.id === business.id,
  }));
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    void session.start();
    return () => { alive.current = false; session.dispose(); };
  }, [session]);
  const count = state.data?.gallery.length ?? 0;
  const unavailable = state.busy || state.loading || state.needsRefresh || !state.data;
  const retries = state.failedDeletes.filter((image) => !state.data?.gallery.some((entry) => entry.id === image.id));
  const images = [...(state.data?.gallery ?? []), ...retries];

  return <section className="space-y-6" aria-label="Métricas y galería de tu emprendimiento" aria-busy={state.loading || state.busy}>
    <AnalyticsMetrics data={state.data} fallbackViews={business.views_count} />
    <p className="text-xs text-mist">Los clics son eventos de intención de contacto, no conversaciones ni ventas verificadas.</p>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void session.refresh()} disabled={state.busy || state.loading}
        className="rounded-xl border border-slateVeil px-4 py-2 text-sm text-electricCyan disabled:opacity-40">Actualizar métricas y galería</button>
      {state.loading && <p role="status" className="text-sm text-mist">Actualizando datos...</p>}
    </div>
    {state.readError && <p role="alert" className="text-sm text-amber-300">{state.readError} Los datos anteriores, si existen, pueden estar desactualizados.</p>}
    {state.mutationError && <p role="alert" className="text-sm text-red-300">{state.mutationError}</p>}
    {state.notice && <p role="status" className="text-sm text-tealPulse">{state.notice}</p>}
    <div className="space-y-5 rounded-3xl border border-slateVeil bg-carbon p-6">
      <h2 className="text-xl font-bold">Galería de productos</h2>
      <p className="text-sm text-mist">{state.data ? `${count} de 5 imágenes. Espacios disponibles: ${Math.max(0, 5 - count)}.` : 'Capacidad disponible cuando se carguen los datos.'} Una limpieza pendiente puede ocupar un espacio.</p>
      <p className="text-xs text-mist">JPEG, PNG o WebP, máximo 5 MiB por imagen. Una imagen por envío. No subas contenido confidencial.</p>
      {state.data && !images.length && <p className="text-sm text-mist">Todavía no tienes imágenes de productos.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {images.map((image, index) => {
          const retry = state.failedDeletes.some((entry) => entry.id === image.id);
          return <div key={image.id} className="space-y-2 overflow-hidden rounded-xl border border-slateVeil bg-abyss p-2">
            <GalleryImage image={image} description={galleryDescription(image, business.name, index)} className="aspect-square w-full rounded-lg object-cover" />
            <p className="break-words text-xs text-mist">{galleryDescription(image, business.name, index)}</p>
            {retry && <p className="text-xs text-amber-300">Eliminación pendiente de confirmar.</p>}
            <button type="button" disabled={unavailable} onClick={() => void session.remove(image)}
              aria-label={`${retry ? 'Reintentar eliminación de' : 'Eliminar'} ${galleryDescription(image, business.name, index)}`}
              className="rounded-lg border border-slateVeil px-3 py-2 text-xs text-red-300 disabled:opacity-40">{retry ? 'Reintentar eliminación' : 'Eliminar'}</button>
          </div>;
        })}
      </div>
      <form className="space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        const saved = await session.upload(file, caption);
        if (saved && alive.current) { setFile(null); setCaption(''); if (input.current) input.current.value = ''; }
      }}>
        <fieldset disabled={unavailable || count >= 5} className="space-y-4 disabled:opacity-50">
          <label className="block text-sm text-mist">Imagen del producto
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" required
              onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)} className="mt-2 block w-full text-sm" />
          </label>
          <label className="block text-sm text-mist">Descripción opcional (máximo 200 caracteres)
            <input type="text" value={caption} maxLength={200} onChange={(event) => setCaption(event.target.value)}
              className="mt-2 block w-full rounded-xl border border-slateVeil bg-abyss p-3 text-luminous" />
          </label>
          <button type="submit" disabled={!file} className="rounded-xl bg-electricCyan px-5 py-3 font-semibold text-deepInk disabled:opacity-40">{state.busy ? 'Procesando...' : 'Subir imagen'}</button>
        </fieldset>
      </form>
      {count >= 5 && <p className="text-sm text-amber-300">Has alcanzado el límite de cinco imágenes.</p>}
    </div>
  </section>;
}
