'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  PlusCircle,
  Compass,
  User,
  ShieldCheck,
  Building2,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function DashboardPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login?redirectTo=/dashboard');
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading) {
    return (
      <main className="min-h-[calc(100vh-80px)] bg-canvas flex items-center justify-center p-6">
        <div className="w-10 h-10 border-2 border-electricCyan border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  return (
    <main className="min-h-screen bg-canvas text-luminous py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[400px] overflow-hidden opacity-30"
      >
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-electricCyan/15 blur-[140px] rounded-full" />
      </div>

      <div className="max-w-5xl mx-auto relative z-10 space-y-8">
        {/* Welcome Header */}
        <div className="rounded-3xl bg-carbon border border-slateVeil p-6 sm:p-10 shadow-2xl relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slateVeil/50 border border-slateVeil text-xs font-semibold text-tealPulse">
              <User className="w-3.5 h-3.5" />
              <span>Cuenta Activa</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-luminous">
              Hola, {user.name}
            </h1>
            <p className="text-mist text-sm">{user.email}</p>
            {user.role === 'ADMIN' && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-electricCyan/15 text-electricCyan border border-electricCyan/30 text-xs font-bold mt-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                Rol: Administrador
              </span>
            )}
          </div>

          <Link
            href="/emprendimientos/nuevo"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-electricCyan text-deepInk font-bold text-sm shadow-lg shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all hover:scale-105 active:scale-95 shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Publicar Emprendimiento</span>
          </Link>
        </div>

        {/* Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-carbon border border-slateVeil p-6 space-y-4">
            <div className="w-10 h-10 rounded-xl bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse">
              <Building2 className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-luminous">Mis Emprendimientos</h3>
            <p className="text-xs sm:text-sm text-mist leading-relaxed">
              Consulta el estado de aprobación y actualización de tus proyectos enviados a la plataforma.
            </p>
            <div className="p-4 rounded-xl bg-abyss/80 border border-slateVeil/60 flex items-center gap-3">
              <Clock className="w-5 h-5 text-tealPulse shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-luminous">Revisión de proyectos</p>
                <p className="text-mist">Las solicitudes se revisan en un plazo de 24 a 48 horas.</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-carbon border border-slateVeil p-6 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-electricCyan">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-luminous">Explorar Catálogo</h3>
              <p className="text-xs sm:text-sm text-mist leading-relaxed">
                Descubre otros talentos locales, filtra por sectores y apoya el ecosistema independiente.
              </p>
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm font-semibold text-tealPulse hover:text-electricCyan transition-colors pt-2"
            >
              <span>Ir al catálogo principal</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

