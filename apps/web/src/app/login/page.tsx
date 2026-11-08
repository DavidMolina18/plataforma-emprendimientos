import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import { LoginForm } from '../../components/LoginForm';

export const metadata: Metadata = {
  title: 'Iniciar Sesión | Plataforma Emprendimientos',
  description: 'Ingresa a tu cuenta para administrar o registrar tu emprendimiento local.',
};

export default function LoginPage() {
  return (
    <main className="min-h-[calc(100vh-80px)] bg-canvas flex flex-col justify-center py-12 sm:py-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Ambient background glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[400px] bg-electricCyan/10 blur-[130px] rounded-full"
      />

      <div className="max-w-md w-full mx-auto relative z-10">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-mist hover:text-electricCyan transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al inicio</span>
        </Link>

        {/* Card */}
        <div className="rounded-2xl bg-carbon border border-slateVeil p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slateVeil/50 border border-slateVeil text-tealPulse mb-3 shadow-inner">
              <Sparkles className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-luminous tracking-tight">
              Bienvenido de nuevo
            </h1>
            <p className="text-xs sm:text-sm text-mist mt-1.5">
              Ingresa tus credenciales para acceder a tu cuenta
            </p>
          </div>

          <Suspense fallback={<div className="h-48 flex items-center justify-center text-mist text-sm">Cargando formulario...</div>}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

