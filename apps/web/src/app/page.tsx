import { Suspense } from 'react';
import { fetchApprovedBusinesses, fetchCategories } from '../lib/api';
import { CatalogExplorer } from '../components/CatalogExplorer';
import { parseCategoryDirectory } from '../components/catalog-category';
import { Compass } from 'lucide-react';

export const revalidate = 30;

export default async function HomePage() {
  const [initialBusinesses, directory] = await Promise.all([fetchApprovedBusinesses(), fetchCategories()]);
  const categories = parseCategoryDirectory(directory);

  return (
    <main className="min-h-screen bg-canvas text-luminous relative overflow-hidden">
      {/* Background Cinematic Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[600px] overflow-hidden opacity-40"
      >
        <div className="absolute -top-[200px] left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-electricCyan/15 blur-[140px] rounded-full" />
        <div className="absolute top-[100px] left-1/4 w-[400px] h-[350px] bg-tealPulse/10 blur-[120px] rounded-full" />
      </div>

      {/* Cinematic Hero Section */}
      <section className="relative pt-24 sm:pt-32 pb-12 sm:pb-16 px-4 sm:px-6 lg:px-8 text-center max-w-4xl mx-auto z-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-carbon/80 border border-slateVeil/80 text-xs sm:text-sm text-tealPulse mb-6 backdrop-blur-md">
          <Compass className="w-3.5 h-3.5" />
          <span className="font-medium tracking-wide">Directorio Oficial de Emprendedores</span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-luminous leading-[1.1] mb-6">
          Descubre las historias detrás del{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-electricCyan via-tealPulse to-luminous">
            talento local
          </span>
        </h1>

        <p className="text-base sm:text-lg md:text-xl text-mist max-w-2xl mx-auto leading-relaxed">
          Explora proyectos auténticos, marcas independientes y propuestas con propósito.
          Conecta directamente con cada creador a un clic de distancia.
        </p>
      </section>

      {/* Interactive Catalog with Search, Filters and Animated Cascading Grid */}
      <Suspense fallback={<p role="status" className="py-8 text-center text-mist">Cargando catálogo...</p>}>
        <CatalogExplorer initialBusinesses={initialBusinesses} categories={categories} />
      </Suspense>
    </main>
  );
}
