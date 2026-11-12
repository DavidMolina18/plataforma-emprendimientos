'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { BusinessGalleryImage } from '../types/business';
import { galleryDescription, galleryIndex, galleryMotion, orderedGallery } from './product-gallery';

export function GalleryImage({ image, description, className = '' }: {
  image: BusinessGalleryImage; description: string; className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (failedUrl === image.image_url) {
    return <span role="img" aria-label={`${description}. Imagen no disponible`} className={`flex items-center justify-center bg-abyss p-4 text-mist ${className}`}>Imagen no disponible</span>;
  }
  // Native images allow arbitrary trusted API storage hosts without changing
  // Next image configuration; fixed aspect boxes prevent layout shifts.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={image.image_url} alt={description} loading="lazy" className={className}
    onError={() => setFailedUrl(image.image_url)} />;
}

export function ProductGallery({ images, businessName }: {
  images?: BusinessGalleryImage[]; businessName: string;
}) {
  const gallery = orderedGallery(images);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const labelId = useId();
  const descriptionId = useId();
  const reducedMotion = useReducedMotion();
  const index = gallery.findIndex((image) => image.id === selectedId);
  const selected = gallery[index];

  useEffect(() => {
    if (selectedId && !selected) dialog.current?.close();
  }, [selectedId, selected]);
  useEffect(() => {
    const element = dialog.current;
    return () => { if (element?.open) element.close(); };
  }, []);

  if (!gallery.length) return null;
  const move = (direction: number) => setSelectedId(gallery[galleryIndex(index, direction, gallery.length)].id);

  return (
    <section className="mt-12 sm:mt-16 space-y-5" aria-labelledby={labelId}>
      <h2 id={labelId} className="text-2xl font-bold text-luminous">Nuestros productos</h2>
      <p className="text-sm text-mist">Selecciona una imagen para ampliarla.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {gallery.map((image, position) => {
          const description = galleryDescription(image, businessName, position);
          return <button key={image.id} type="button" aria-label={`Ampliar: ${description}`}
            aria-haspopup="dialog" className="overflow-hidden rounded-2xl border border-slateVeil bg-carbon text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-electricCyan"
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setSelectedId(image.id);
              dialog.current?.showModal();
            }}>
            <GalleryImage image={image} description={description} className="aspect-square w-full object-cover" />
            <span className="block truncate px-3 py-2 text-xs text-mist">{description}</span>
          </button>;
        })}
      </div>
      <dialog ref={dialog} aria-label={`Galería de productos de ${businessName}`} aria-describedby={descriptionId}
        className="m-auto max-h-[90dvh] w-[min(94vw,56rem)] overflow-y-auto rounded-2xl border border-slateVeil bg-canvas p-4 text-luminous shadow-2xl backdrop:bg-black/80 sm:p-6"
        onClose={() => {
          setSelectedId(null);
          if (trigger.current?.isConnected) trigger.current.focus();
        }}
        onKeyDown={(event) => {
          if (selected && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            event.preventDefault();
            move(event.key === 'ArrowRight' ? 1 : -1);
          }
        }}>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="font-semibold">Galería de productos</h3>
          <button type="button" autoFocus onClick={() => dialog.current?.close()}
            className="rounded-lg border border-slateVeil px-4 py-2 text-electricCyan focus-visible:outline focus-visible:outline-2">Cerrar galería</button>
        </div>
        {selected && <motion.div key={selected.id} {...galleryMotion(Boolean(reducedMotion))}>
          <GalleryImage key={selected.image_url} image={selected} description={galleryDescription(selected, businessName, index)}
            className="max-h-[60dvh] min-h-40 w-full object-contain" />
        </motion.div>}
        <p id={descriptionId} aria-live="polite" className="my-4 text-sm text-mist">
          {selected ? `${index + 1} de ${gallery.length}: ${galleryDescription(selected, businessName, index)}` : 'Selecciona un producto.'}
        </p>
        <div className="flex justify-between gap-4">
          <button type="button" disabled={index <= 0} onClick={() => move(-1)} className="rounded-lg border border-slateVeil px-4 py-2 disabled:opacity-40">Anterior</button>
          <button type="button" disabled={index < 0 || index >= gallery.length - 1} onClick={() => move(1)} className="rounded-lg border border-slateVeil px-4 py-2 disabled:opacity-40">Siguiente</button>
        </div>
      </dialog>
    </section>
  );
}
