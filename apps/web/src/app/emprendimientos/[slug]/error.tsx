'use client';

import React from 'react';
import Link from 'next/link';

export default function BusinessDetailError({ reset }: { reset: () => void }) {
  return <section role="alert" className="mx-auto max-w-xl px-6 py-20 text-luminous">
    <h1 className="text-2xl font-bold">No fue posible cargar el emprendimiento</h1>
    <p className="mt-3 text-mist">Ocurrió un problema al consultar el perfil. Intenta de nuevo.</p>
    <div className="mt-6 flex gap-6">
      <button type="button" onClick={reset} className="text-electricCyan">Reintentar</button>
      <Link href="/" className="text-electricCyan">Volver al catálogo</Link>
    </div>
  </section>;
}
