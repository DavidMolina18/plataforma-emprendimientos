'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
  Store,
  Truck,
  MessageCircle,
  ExternalLink,
  Edit3,
  Share2,
  Check,
  Clock,
  CheckCircle2,
  XCircle,
  Sparkles,
  ArrowRight,
  PlusCircle,
  Loader2,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import type { Business } from '../../types/business';
import { useAuth } from '../../context/AuthContext';
import { fetchMyBusiness } from '../../lib/api';
import { BusinessCard } from '../../components/BusinessCard';
import { EditBusinessModal } from '../../components/EditBusinessModal';
import { EditBusinessLocationModal } from '../../components/EditBusinessLocationModal';
import { shouldRedirectToLogin } from '../../components/logout-navigation';
import { BusinessInsights } from '../../components/BusinessInsights';
import { BusinessHoursEditor } from '../../components/BusinessHoursEditor';
import { OwnerDrops } from '../../components/OwnerDrops';
import { BusinessAnalyticsPanel } from '../../components/BusinessAnalyticsPanel';
import { BusinessQrKit } from '../../components/BusinessQrKit';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: 'easeOut' },
  },
};

export default function DashboardPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  // Remount synchronously on auth ownership changes, before effects run.
  return <DashboardSession key={JSON.stringify([user?.id, isAuthenticated, isLoading])} />;
}

function DashboardSession() {
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading, getLogoutPhase } = useAuth();

  const [business, setBusiness] = useState<Business | null>(null);
  const [loadingBusiness, setLoadingBusiness] = useState(true);
  const [businessToken, setBusinessToken] = useState(token);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [businessError, setBusinessError] = useState(false);
  const businessRequest = useRef(0);
  const businessAbort = useRef<AbortController | null>(null);
  const hoursIdentity = useRef({ id: business?.id, token });
  hoursIdentity.current = { id: business?.id, token };

  // Authentication Guard
  useEffect(() => {
    if (shouldRedirectToLogin(isLoading, isAuthenticated, getLogoutPhase())) {
      router.push('/login?redirectTo=/dashboard');
    }
  }, [isLoading, isAuthenticated, getLogoutPhase, router]);

  // Load business owned by active user
  const loadBusiness = useCallback(async () => {
    if (!token) return;
    const version = ++businessRequest.current;
    businessAbort.current?.abort();
    const controller = new AbortController();
    businessAbort.current = controller;
    try {
      setLoadingBusiness(true);
      setBusinessToken(token);
      setBusinessError(false);
      const data = await fetchMyBusiness(token, controller.signal);
      if (version === businessRequest.current) setBusiness(data);
    } catch {
      if (version === businessRequest.current) setBusinessError(true);
    } finally {
      if (version === businessRequest.current) setLoadingBusiness(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      void loadBusiness();
    } else if (!isLoading) {
      setLoadingBusiness(false);
    }
    return () => { businessRequest.current += 1; businessAbort.current?.abort(); };
  }, [token, isLoading, loadBusiness]);

  const copyPublicUrl = () => {
    if (!business) return;
    const url = `${window.location.origin}/emprendimientos/${business.slug}`;
    navigator.clipboard.writeText(url);
    setToastMessage('¡Enlace público copiado al portapapeles!');
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  if (isLoading || ((loadingBusiness || businessToken !== token) && isAuthenticated)) {
    return (
      <main className="min-h-[calc(100vh-80px)] bg-canvas flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-2 border-electricCyan border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-mist text-sm font-medium">Cargando panel de control...</p>
        </div>
      </main>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (businessError) return <main className="min-h-screen bg-canvas p-8 text-luminous">
    <p role="alert">No fue posible cargar tu emprendimiento. No se han reemplazado tus datos.</p>
    <button type="button" onClick={() => void loadBusiness()} className="mt-4 text-electricCyan">Reintentar</button>
  </main>;

  return (
    <main className="min-h-screen bg-canvas text-luminous py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Cinematic Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[500px] overflow-hidden opacity-30"
      >
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-electricCyan/15 blur-[140px] rounded-full" />
        <div className="absolute top-20 right-1/4 w-[350px] h-[350px] bg-tealPulse/10 blur-[130px] rounded-full" />
      </div>

      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-24 right-4 sm:right-8 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-carbon border border-electricCyan text-luminous text-sm shadow-[0_0_25px_rgba(51,221,255,0.25)] backdrop-blur-xl"
          >
            <div className="w-5 h-5 rounded-full bg-electricCyan/20 text-electricCyan flex items-center justify-center">
              <Check className="w-3.5 h-3.5" />
            </div>
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-6xl mx-auto relative z-10 space-y-10">
        {/* =========================================================================
            CASE A: EMPTY STATE (User has no registered business yet)
            ========================================================================= */}
        {!business ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="max-w-3xl mx-auto rounded-3xl bg-carbon border border-slateVeil/40 p-8 sm:p-14 text-center shadow-2xl relative overflow-hidden"
          >
            {/* Focalized light */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 bg-electricCyan/20 blur-[120px] rounded-full"
            />

            <div className="w-16 h-16 rounded-2xl bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse mx-auto mb-6 shadow-inner">
              <Sparkles className="w-8 h-8" />
            </div>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slateVeil/50 border border-slateVeil text-xs font-semibold text-tealPulse mb-4">
              <span>Directorio de Marcas Locales</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold text-luminous tracking-tight leading-tight mb-4">
              Humaniza tu marca y cuenta tu historia
            </h1>

            <p className="text-base sm:text-lg text-mist max-w-xl mx-auto leading-relaxed mb-8">
              Aún no tienes un emprendimiento registrado con tu cuenta ({user.email}). Publica tu propuesta, conecta con compradores directos por WhatsApp y visibiliza tu talento.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                href="/emprendimientos/nuevo"
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-electricCyan text-deepInk font-bold text-base shadow-xl shadow-electricCyan/25 hover:shadow-electricCyan/40 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <PlusCircle className="w-5 h-5" />
                <span>+ Registrar mi Emprendimiento</span>
              </Link>

              <Link
                href="/"
                className="w-full sm:w-auto px-6 py-4 rounded-xl bg-abyss border border-slateVeil text-mist hover:text-luminous font-medium text-sm hover:bg-slateVeil/40 transition-colors"
              >
                Explorar otros proyectos
              </Link>
            </div>
          </motion.div>
        ) : (
          /* =========================================================================
             CASE B: ENTREPRENEUR PANEL (Business exists)
             ========================================================================= */
          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-8"
          >
            {/* Header & Status Banner */}
            <motion.section
              variants={itemVariants}
              className="rounded-3xl bg-carbon border border-slateVeil/40 p-6 sm:p-8 shadow-2xl relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6"
            >
              <div className="flex items-center gap-5">
                {/* Logo / Avatar thumbnail */}
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border-2 border-slateVeil bg-abyss shrink-0 shadow-lg">
                  {business.logo_image ? (
                    <Image
                      src={business.logo_image}
                      alt={business.name}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-tealPulse font-bold text-xl">
                      {business.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-luminous tracking-tight truncate">
                      {business.name}
                    </h1>

                    {/* Status Badge with Soft Pulse */}
                    {business.status === 'APPROVED' && (
                      <motion.span
                        animate={{ opacity: [0.85, 1, 0.85] }}
                        transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-[0_0_15px_rgba(16,185,129,0.2)]"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                        <span>Publicado & Visible</span>
                      </motion.span>
                    )}

                    {business.status === 'PENDING' && (
                      <motion.span
                        animate={{ opacity: [0.85, 1, 0.85] }}
                        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.2)]"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-400" />
                        <span>En proceso de moderación</span>
                      </motion.span>
                    )}

                    {business.status === 'REJECTED' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-500/15 text-red-400 border border-red-500/30 shadow-[0_0_15px_rgba(239,68,68,0.2)]">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Requiere ajustes</span>
                      </span>
                    )}
                  </div>

                  {business.tagline && (
                    <p className="text-mist text-xs sm:text-sm truncate max-w-xl">
                      {business.tagline}
                    </p>
                  )}
                </div>
              </div>

              {/* Action Buttons in Header */}
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button type="button" onClick={() => setLocationModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-electricCyan/10 border border-electricCyan/50 text-sm font-semibold text-electricCyan">
                  Editar ubicación
                </button>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-sm font-semibold text-luminous hover:border-electricCyan/60 hover:text-electricCyan transition-all flex items-center gap-2 cursor-pointer"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Editar Detalles</span>
                </button>

                <button
                  type="button"
                  onClick={copyPublicUrl}
                  className="p-2.5 rounded-xl bg-abyss border border-slateVeil text-mist hover:text-luminous hover:border-slateVeil transition-colors cursor-pointer"
                  title="Copiar enlace"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </motion.section>

            {token && <BusinessAnalyticsPanel key={`analytics-${business.id}`} businessId={business.id} token={token} />}
            {token && <BusinessInsights key={`insights-${business.id}`} business={business} token={token} showLegacyMetrics={false} />}
            {token && <OwnerDrops key={`drops-${business.id}`} business={business} token={token} />}
            {token && <BusinessHoursEditor key={`hours-${business.id}`} business={business} token={token}
              onConfirmed={(id, savedToken, hours) => {
                if (hoursIdentity.current.id !== id || hoursIdentity.current.token !== savedToken) return;
                businessRequest.current++;
                businessAbort.current?.abort();
                setBusiness((current) => current?.id === id ? { ...current, opening_hours: hours } : current);
              }} />}
            <BusinessQrKit business={business} />

            {/* Existing sector and contact information */}
            <motion.section variants={itemVariants} className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Card 2: Estado del Perfil & Modalidad */}
              <div className="rounded-2xl bg-carbon border border-slateVeil/40 p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-semibold uppercase tracking-wider text-mist">
                    Sector & Modalidad
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-slateVeil/50 border border-slateVeil flex items-center justify-center text-tealPulse">
                    {business.modality === 'ONLINE' ? (
                      <Truck className="w-4 h-4" />
                    ) : (
                      <Store className="w-4 h-4" />
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-lg font-bold text-luminous truncate">
                    {business.category?.name ?? 'Emprendimiento'}
                  </p>
                  <p className="text-xs text-mist truncate">
                    {business.modality === 'ONLINE' ? 'En línea' : business.modality === 'HYBRID' ? 'Híbrido' : 'Físico'}
                    {business.address ? ` · ${business.address}` : ''}
                  </p>
                  {!!business.delivery_zones?.length && <p className="text-xs text-mist">{business.delivery_zones.join(', ')}</p>}
                </div>
              </div>

              {/* Card 3: Enlace Directo & Contacto */}
              <div className="rounded-2xl bg-carbon border border-slateVeil/40 p-6 shadow-xl relative overflow-hidden flex flex-col justify-between">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-semibold uppercase tracking-wider text-mist">
                    Canal WhatsApp
                  </span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-lg font-bold text-luminous tracking-tight">
                    {business.whatsapp}
                  </p>
                  <p className="text-xs text-mist truncate">
                    Conexión directa wa.me configurada
                  </p>
                </div>
              </div>
            </motion.section>

            {/* Previsualización en Catálogo & Controles */}
            <motion.section
              variants={itemVariants}
              className="rounded-3xl bg-carbon border border-slateVeil/40 p-6 sm:p-8 shadow-2xl space-y-6"
            >
              <div>
                <h2 className="text-xl font-bold text-luminous">
                  Previsualización & Control de Ficha
                </h2>
                <p className="text-xs sm:text-sm text-mist mt-1">
                  Así es como los usuarios descubren y exploran tu tarjeta en la grilla principal
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-2">
                {/* Left Column: Business Card Preview */}
                <div className="lg:col-span-4 w-full max-w-[280px] sm:max-w-[300px] mx-auto lg:mx-0">
                  <div className="p-3 rounded-2xl bg-abyss/80 border border-slateVeil/60 shadow-inner">
                    <p className="text-[11px] font-semibold text-mist/70 uppercase tracking-wider text-center mb-2.5">
                      Vista en Catálogo
                    </p>
                    <BusinessCard business={business} />
                  </div>
                </div>

                {/* Right Column: Quick Action Controls */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Public Link Card */}
                  <div className="p-6 rounded-2xl bg-abyss/60 border border-slateVeil/60 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-mist uppercase tracking-wider">
                        Enlace Público de tu Ficha
                      </span>
                      <span className="text-[11px] text-tealPulse font-mono">
                        /emprendimientos/{business.slug}
                      </span>
                    </div>

                    <p className="text-xs text-mist leading-relaxed">
                      Comparte este enlace en tus redes sociales (Instagram, TikTok, WhatsApp) para que tus clientes conozcan la historia detrás de tu proyecto.
                    </p>

                    <div className="flex flex-wrap gap-3 pt-2">
                      {business.status === 'APPROVED' ? (
                        <Link
                          href={`/emprendimientos/${business.slug}`}
                          className="px-5 py-2.5 rounded-xl bg-electricCyan text-deepInk font-bold text-xs sm:text-sm shadow-md shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all flex items-center gap-2 cursor-pointer"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Ver Perfil Público</span>
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="px-5 py-2.5 rounded-xl bg-slateVeil/50 border border-slateVeil text-mist/60 font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-not-allowed"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Visible tras Aprobación</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={copyPublicUrl}
                        className="px-5 py-2.5 rounded-xl bg-carbon border border-slateVeil text-luminous hover:text-electricCyan hover:border-electricCyan text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Compartir Ficha</span>
                      </button>
                    </div>
                  </div>

                  {/* Moderation note if pending or rejected */}
                  {business.status === 'PENDING' && (
                    <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs sm:text-sm text-amber-300">
                      <Clock className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
                      <div>
                        <p className="font-semibold text-amber-200">
                          Tu solicitud está en cola de moderación
                        </p>
                        <p className="text-amber-300/80 mt-0.5 text-xs">
                          El equipo revisa la calidad de las imágenes y la historia para asegurar la mejor experiencia. Estará disponible públicamente muy pronto.
                        </p>
                      </div>
                    </div>
                  )}

                  {business.status === 'REJECTED' && (
                    <div className="p-5 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-start gap-3 text-xs sm:text-sm text-red-300">
                      <XCircle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />
                      <div>
                        <p className="font-semibold text-red-200">
                          Tu solicitud necesita ajustes
                        </p>
                        <p className="text-red-300/80 mt-0.5 text-xs">
                          Por favor actualiza los detalles de tu emprendimiento o contáctanos para revisar nuevamente tu solicitud.
                        </p>
                        <button
                          type="button"
                          onClick={() => setEditModalOpen(true)}
                          className="mt-2.5 px-3 py-1.5 rounded-lg bg-red-500/20 text-red-200 border border-red-500/40 text-xs font-semibold hover:bg-red-500/30 transition-colors"
                        >
                          Modificar información
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.section>
          </motion.div>
        )}
      </div>

      {/* Edit Business Details Modal */}
      {business && token && locationModalOpen && <EditBusinessLocationModal business={business} token={token}
        onClose={() => setLocationModalOpen(false)} onUpdated={(updated) => {
          setBusiness((current) => current?.id === updated.id ? updated : current);
        }} />}
      {business && token && (
        <EditBusinessModal
          isOpen={editModalOpen}
          onClose={() => setEditModalOpen(false)}
          business={business}
          token={token}
          onUpdated={(updated) => {
            setBusiness(updated);
            setToastMessage('¡Emprendimiento actualizado con éxito!');
            setTimeout(() => setToastMessage(null), 3000);
          }}
        />
      )}
    </main>
  );
}
