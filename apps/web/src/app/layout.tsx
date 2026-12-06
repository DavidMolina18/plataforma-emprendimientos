import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AuthProvider } from '../context/AuthContext';
import { FavoritesProvider } from '../context/FavoritesContext';
import { Navbar } from '../components/Navbar';

export const metadata: Metadata = {
  title: 'Catálogo de Emprendimientos Locales | Historias y Talento',
  description:
    'Descubre las historias detrás del talento local. Conecta con marcas independientes y emprendedores.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es" className="dark">
      <body className="bg-canvas text-luminous tracking-[0.025em] min-h-screen flex flex-col">
        <AuthProvider>
          <FavoritesProvider>
            <Navbar />
            <div className="flex-1">{children}</div>
          </FavoritesProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
