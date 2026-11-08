import type { Metadata } from 'next';
import Link from 'next/link';
import { fetchCategories, fetchApprovedBusinesses } from '../../lib/api';
import { FolderTree, Store, ArrowRight } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Categorías de Emprendimientos | Plataforma',
  description: 'Explora todos los sectores y categorías de marcas locales independientes.',
};

export const revalidate = 30;

export default async function CategoriesPage() {
  const [categories, businesses] = await Promise.all([
    fetchCategories(),
    fetchApprovedBusinesses(),
  ]);

  // Count businesses per category
  const counts = new Map<string, number>();
  businesses.forEach((b) => {
    const catId = b.category?.id || b.category_id;
    if (catId) {
      counts.set(catId, (counts.get(catId) || 0) + 1);
    }
  });

  return (
    <main className="min-h-screen bg-canvas text-luminous py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[400px] overflow-hidden opacity-30"
      >
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-electricCyan/15 blur-[140px] rounded-full" />
      </div>

      <div className="max-w-5xl mx-auto relative z-10">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slateVeil/50 border border-slateVeil text-xs font-semibold text-tealPulse mb-4">
            <FolderTree className="w-3.5 h-3.5" />
            <span>Sectores Creativos & Comerciales</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-luminous">
            Explora por Categorías
          </h1>
          <p className="text-mist text-sm sm:text-base max-w-lg mx-auto mt-2 leading-relaxed">
            Descubre emprendimientos organizados por su industria, técnica y especialidad.
          </p>
        </div>

        {categories.length === 0 ? (
          <div className="text-center py-16 bg-carbon/40 rounded-2xl border border-slateVeil p-8">
            <p className="text-mist">Aún no hay categorías registradas.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
            {categories.map((category) => {
              const count = counts.get(category.id) || 0;
              return (
                <Link
                  key={category.id}
                  href={`/?categoryId=${category.id}`}
                  className="group block p-6 rounded-2xl bg-carbon border border-slateVeil hover:border-electricCyan transition-all duration-300 shadow-lg hover:shadow-[0_0_25px_rgba(51,221,255,0.12)] hover:-translate-y-1"
                >
                  <div className="w-12 h-12 rounded-xl bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse group-hover:border-electricCyan/50 group-hover:text-electricCyan transition-colors mb-4">
                    <Store className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-luminous group-hover:text-electricCyan transition-colors">
                    {category.name}
                  </h3>
                  <p className="text-xs text-mist mt-1">
                    {count} {count === 1 ? 'emprendimiento registrado' : 'emprendimientos registrados'}
                  </p>
                  <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-tealPulse group-hover:translate-x-1 transition-transform">
                    <span>Ver proyectos</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

