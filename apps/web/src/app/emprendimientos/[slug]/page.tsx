import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Eye, MapPin, Store } from 'lucide-react';
import { fetchBusinessBySlug } from '../../../lib/api';
import { WhatsAppButton } from '../../../components/WhatsAppButton';
import { ProductGallery } from '../../../components/ProductGallery';
import { DropBadge } from '../../../components/DropBadge';
import { BookmarkButton } from '../../../components/BookmarkButton';
import { ProfileTelemetry } from '../../../components/ProfileTelemetry';
import { DirectionsMenu } from '../../../components/DirectionsMenu';
import { BusinessHoursBadge, BusinessWeeklyHours } from '../../../components/BusinessHours';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ ref?: string | string[] }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const business = await fetchBusinessBySlug(slug);

  if (!business) {
    return {
      title: 'Emprendimiento no encontrado',
      description: 'El perfil solicitado no existe o no se encuentra disponible.',
    };
  }

  const title = `${business.name} | Historias de Talento Local`;
  const description =
    business.tagline ||
    (business.story ? business.story.slice(0, 155) + '...' : 'Descubre este emprendimiento local.');
  const imageList = [];
  if (business.cover_image) imageList.push(business.cover_image);
  if (business.logo_image) imageList.push(business.logo_image);

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'profile',
      images: imageList.length > 0 ? imageList : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: imageList.length > 0 ? imageList : undefined,
    },
  };
}

export default async function BusinessProfilePage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const business = await fetchBusinessBySlug(slug);

  if (!business) {
    notFound();
  }

  const categoryName = business.category?.name ?? 'Emprendimiento';
  const query = await searchParams;
  const referral = typeof query?.ref === 'string' ? query.ref : null;

  return (
    <div className="min-h-screen bg-canvas text-luminous pb-32 relative">
      <ProfileTelemetry key={JSON.stringify([business.id, referral])} businessId={business.id} referral={referral} />
      {/* Breadcrumb Navigation */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-3 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-mist hover:text-electricCyan text-sm font-medium transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al catálogo</span>
        </Link>

        {/* Desktop CTA */}
        <div className="hidden sm:block">
          <WhatsAppButton
            businessId={business.id}
            whatsapp={business.whatsapp}
            businessName={business.name}
            label="Escribir por WhatsApp"
            className="py-2 px-5 text-sm"
          />
        </div>
      </div>

      {/* Main Container */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8">
        {/* Cover Banner (16:9 Aspect Ratio with Canvas Gradient Mask) */}
        <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-carbon border border-carbon shadow-2xl">
          {business.cover_image ? (
            <Image
              src={business.cover_image}
              alt={`Portada de ${business.name}`}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 1024px"
              className="object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-carbon via-slateVeil to-abyss flex items-center justify-center">
              <Store className="w-20 h-20 text-slateVeil/80" />
            </div>
          )}

          {/* Mask gradient toward canvas */}
          <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/40 to-transparent pointer-events-none" />
        </div>

        {/* Profile Identity Bar: Avatar & Key Badges */}
        <div className="relative -mt-16 sm:-mt-20 z-20 px-2 sm:px-4 flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-8 border-b border-carbon">
          <div className="flex flex-col sm:flex-row items-start sm:items-end gap-5">
            {/* Avatar / Logo with slateVeil border */}
            <div className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border-4 border-slateVeil bg-carbon shadow-2xl shrink-0">
              {business.logo_image ? (
                <Image
                  src={business.logo_image}
                  alt={`Logo de ${business.name}`}
                  fill
                  sizes="144px"
                  className="object-cover"
                />
              ) : (
                <div className="w-full h-full bg-slateVeil flex items-center justify-center text-tealPulse text-2xl font-bold">
                  {business.name.slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>

            {/* Name, Tagline & Meta Badges */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#02d6e8]/10 text-[#02d6e8] border border-[#02d6e8]/30 backdrop-blur-sm">
                  {categoryName}
                </span>

                {typeof business.views_count === 'number' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-carbon text-mist border border-slateVeil/50">
                    <Eye className="w-3.5 h-3.5 text-tealPulse" />
                    <span>{business.views_count} vistas</span>
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold text-luminous tracking-tight">
                {business.name}
              </h1>

              {business.tagline && (
                <p className="text-mist text-base sm:text-lg font-normal max-w-2xl">
                  {business.tagline}
                </p>
              )}
            </div>
          </div>

          {/* Social and Location Links */}
          <div className="flex flex-wrap items-center gap-3">
            <BusinessHoursBadge business={business} />
            <BookmarkButton businessId={business.id} businessName={business.name} />
            <DirectionsMenu destination={business} businessId={business.id} source="web" />
            {business.instagram_url && (
              <a
                href={business.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Perfil de Instagram"
                className="p-3 rounded-full bg-carbon border border-slateVeil/60 text-mist hover:text-electricCyan hover:border-electricCyan transition-colors"
              >
                <svg
                  className="w-5 h-5 fill-none stroke-current stroke-2 stroke-linecap-round stroke-linejoin-round"
                  viewBox="0 0 24 24"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
              </a>
            )}

            {business.address && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-carbon border border-slateVeil/60 text-xs text-mist">
                <MapPin className="w-4 h-4 text-tealPulse shrink-0" />
                <span className="truncate max-w-[200px]">{business.address}</span>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6"><BusinessWeeklyHours business={business} /></div>

        {/* Storytelling Section */}
        <section className="mt-12 sm:mt-16 max-w-3xl">
          <DropBadge business={business} businessId={business.id} variant="banner" />
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-tealPulse mb-3">
            <span className="w-2 h-2 rounded-full bg-tealPulse" />
            Nuestra Historia
          </div>

          <h2 className="text-[30px] lg:text-[40px] font-bold text-luminous leading-tight tracking-tight mb-8">
            El propósito y la pasión detrás de {business.name}
          </h2>

          <div className="text-[16px] text-mist leading-relaxed space-y-6">
            {business.story.split('\n\n').map((paragraph, index) => (
              <p key={index} className="leading-8">
                {paragraph}
              </p>
            ))}
          </div>

          {/* Primary Featured CTA in Content */}
          <div className="mt-12 p-8 rounded-2xl bg-gradient-to-br from-carbon to-abyss border border-slateVeil/60 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <h3 className="text-xl font-bold text-luminous">¿Listo para conectar?</h3>
              <p className="text-mist text-sm mt-1">
                Escribe directamente al equipo de {business.name} para pedidos o consultas.
              </p>
            </div>
            <WhatsAppButton
              businessId={business.id}
              whatsapp={business.whatsapp}
              businessName={business.name}
              label="Contactar por WhatsApp"
              className="w-full sm:w-auto"
            />
          </div>
        </section>
        <ProductGallery key={business.id} images={business.gallery} businessName={business.name} />
      </main>

      {/* Floating CTA bar on mobile screens */}
      <aside
        aria-label="Contacto directo"
        className="fixed bottom-0 inset-x-0 sm:hidden z-50 p-4 bg-canvas/95 backdrop-blur-lg border-t border-slateVeil/80 flex items-center justify-between gap-4 shadow-[0_-10px_25px_rgba(0,0,0,0.5)]"
      >
        <div className="min-w-0">
          <p className="text-xs text-mist truncate">Emprendimiento</p>
          <p className="text-sm font-semibold text-luminous truncate">{business.name}</p>
        </div>
        <WhatsAppButton
          businessId={business.id}
          whatsapp={business.whatsapp}
          businessName={business.name}
          label="WhatsApp"
          className="py-2.5 px-5 text-sm shrink-0"
        />
      </aside>
    </div>
  );
}
