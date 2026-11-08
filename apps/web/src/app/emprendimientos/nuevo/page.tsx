'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Lock, Sparkles } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { LoginModal } from '../../../components/LoginModal';
import { NewBusinessForm } from '../../../components/NewBusinessForm';

export default function NewBusinessPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  if (isLoading) {
    return (
      <main className="min-h-[calc(100vh-80px)] bg-canvas flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-electricCyan border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-mist text-sm">Verificando sesión...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas text-luminous py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] overflow-hidden opacity-30"
      >
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-electricCyan/15 blur-[140px] rounded-full" />
      </div>

      <div className="max-w-3xl mx-auto relative z-10">
        {/* Header Breadcrumb */}
        <div className="flex items-center justify-between mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm text-mist hover:text-electricCyan transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al catálogo</span>
          </Link>
        </div>

        {/* Page Title */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slateVeil/50 border border-slateVeil text-xs font-semibold text-tealPulse mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Publicación de Talento Local</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-luminous">
            Registra tu Emprendimiento
          </h1>
          <p className="text-mist text-sm sm:text-base max-w-xl mx-auto mt-2 leading-relaxed">
            Comparte tu historia y conecta con una comunidad que valora lo auténtico y lo local.
          </p>
        </div>

        {isAuthenticated ? (
          <NewBusinessForm />
        ) : (
          <div className="rounded-2xl bg-carbon border border-slateVeil p-8 sm:p-12 text-center max-w-lg mx-auto shadow-2xl">
            <div className="w-14 h-14 rounded-full bg-slateVeil/50 border border-slateVeil flex items-center justify-center text-tealPulse mx-auto mb-4">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-bold text-luminous mb-2">
              Autenticación Requerida
            </h2>
            <p className="text-sm text-mist leading-relaxed mb-6">
              Para publicar y gestionar tu emprendimiento, primero debes iniciar sesión o crear una cuenta gratuita en la plataforma.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="px-6 py-3 rounded-xl bg-electricCyan text-deepInk font-bold text-sm shadow-lg shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all cursor-pointer"
              >
                Iniciar sesión ahora
              </button>
              <Link
                href="/registro?redirectTo=/emprendimientos/nuevo"
                className="px-6 py-3 rounded-xl bg-abyss border border-slateVeil text-luminous font-medium text-sm hover:bg-slateVeil/40 transition-colors"
              >
                Crear cuenta nueva
              </Link>
            </div>

            <LoginModal
              isOpen={loginModalOpen}
              onClose={() => setLoginModalOpen(false)}
              redirectTo="/emprendimientos/nuevo"
              title="Inicia Sesión"
              subtitle="Ingresa para completar el registro de tu emprendimiento"
            />
          </div>
        )}
      </div>
    </main>
  );
}

