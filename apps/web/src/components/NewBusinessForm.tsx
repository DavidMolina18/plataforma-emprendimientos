'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createBusinessSchema } from '@plataforma/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  Tag,
  FolderTree,
  BookOpen,
  MapPin,
  Truck,
  MessageCircle,
  ImageIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import type { Category } from '../types/business';
import { useAuth } from '../context/AuthContext';
import { fetchCategories, uploadBusinessImages, createBusiness } from '../lib/api';
import { ImageUploadZone } from './ImageUploadZone';

type OperatingMode = 'PHYSICAL' | 'DIGITAL';
const categorySchema = createBusinessSchema.pick({ categoryId: true });

export function NewBusinessForm() {
  const router = useRouter();
  const { token, isAuthenticated } = useAuth();

  // Form states
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const { register, watch, handleSubmit, formState: { errors: categoryErrors } } = useForm({
    defaultValues: { categoryId: '' },
    resolver: zodResolver(categorySchema),
  });
  const categoryId = watch('categoryId');
  const [story, setStory] = useState('');
  const [operatingMode, setOperatingMode] = useState<OperatingMode>('PHYSICAL');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [shippingCoverage, setShippingCoverage] = useState('');
  const [countryCode, setCountryCode] = useState('+57');
  const [phone, setPhone] = useState('');

  // Files
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);

  // Categories
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  // Status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState<'idle' | 'uploading' | 'saving' | 'done'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    async function load() {
      try {
        const list = await fetchCategories();
        setCategories(list);
      } catch (err) {
        console.error('Failed to load categories:', err);
      } finally {
        setLoadingCategories(false);
      }
    }
    load();
  }, []);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!name.trim() || name.length < 2) {
      errors.name = 'El nombre debe tener al menos 2 caracteres.';
    }
    if (!story.trim() || story.length < 10) {
      errors.story = 'La historia debe contener al menos 10 caracteres.';
    }

    // WhatsApp E.164 verification
    const cleanDigits = phone.replace(/[^\d]/g, '');
    const cleanPrefix = countryCode.replace(/[^\d]/g, '');
    const fullNumber = `+${cleanPrefix}${cleanDigits}`;
    if (!cleanDigits || cleanDigits.length < 7 || cleanDigits.length > 14) {
      errors.phone = 'Ingresa un número telefónico válido (entre 7 y 14 dígitos).';
    }

    if (operatingMode === 'PHYSICAL' && !address.trim()) {
      errors.address = 'Ingresa la dirección de tu punto de venta.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitBusiness = async ({ categoryId }: { categoryId: string }) => {
    setErrorMessage(null);

    if (!validate()) {
      return;
    }

    if (!token) {
      setErrorMessage('Tu sesión ha expirado. Por favor inicia sesión nuevamente.');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitStep('uploading');

      // 1. Upload images if provided
      let logoUrl: string | null = null;
      let coverUrl: string | null = null;

      if (logoFile || coverFile) {
        const uploadResult = await uploadBusinessImages(logoFile, coverFile, token);
        logoUrl = uploadResult.logoUrl || null;
        coverUrl = uploadResult.coverUrl || null;
      }

      // 2. Format Address
      let finalAddress: string | null = null;
      if (operatingMode === 'PHYSICAL') {
        finalAddress = neighborhood.trim()
          ? `${address.trim()} (${neighborhood.trim()})`
          : address.trim();
      } else if (shippingCoverage.trim()) {
        finalAddress = `Digital - Cobertura: ${shippingCoverage.trim()}`;
      }

      // 3. Format Phone E.164
      const cleanDigits = phone.replace(/[^\d]/g, '');
      const cleanPrefix = countryCode.replace(/[^\d]/g, '');
      const whatsappFormatted = `+${cleanPrefix}${cleanDigits}`;

      // 4. Save Business via Backend
      setSubmitStep('saving');
      const createResult = await createBusiness(
        {
          name: name.trim(),
          tagline: tagline.trim() || undefined,
          story: story.trim(),
          whatsapp: whatsappFormatted,
          categoryId,
          logoUrl,
          coverUrl,
          address: finalAddress,
        },
        token
      );

      if (!createResult.success) {
        setErrorMessage(createResult.error || 'No fue posible crear el emprendimiento.');
        setIsSubmitting(false);
        setSubmitStep('idle');
        return;
      }

      // Success
      setSubmitStep('done');
    } catch (err: unknown) {
      console.error('Error submitting business:', err);
      setErrorMessage(
        err instanceof Error ? err.message : 'Error inesperado al registrar el emprendimiento.'
      );
      setIsSubmitting(false);
      setSubmitStep('idle');
    }
  };

  // Confirmation view upon success
  if (submitStep === 'done') {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-2xl mx-auto rounded-3xl bg-carbon border border-slateVeil p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 bg-tealPulse/20 blur-[100px] rounded-full"
        />

        <div className="w-16 h-16 rounded-full bg-tealPulse/10 border border-tealPulse/30 text-tealPulse flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_rgba(2,214,232,0.2)]">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <h2 className="text-3xl font-extrabold text-luminous tracking-tight mb-3">
          ¡Tu emprendimiento ha sido enviado!
        </h2>

        <p className="text-base text-mist max-w-lg mx-auto leading-relaxed mb-8">
          Está en proceso de revisión por el equipo. Una vez aprobado, tu perfil y
          storytelling estarán visibles en el catálogo público para conectar con miles de personas.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link
            href="/"
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-electricCyan text-deepInk font-bold text-sm shadow-lg shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all flex items-center justify-center gap-2"
          >
            <span>Explorar el catálogo</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/dashboard"
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-abyss border border-slateVeil text-luminous font-medium text-sm hover:bg-slateVeil/50 transition-colors"
          >
            Ir a mi panel de control
          </Link>
        </div>
      </motion.div>
    );
  }

  return (
    <form onSubmit={handleSubmit(submitBusiness, () => {
      setErrorMessage(null);
      validate();
    })} className="space-y-8 max-w-3xl mx-auto">
      {errorMessage && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm"
        >
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMessage}</span>
        </motion.div>
      )}

      {/* SECTION 1: Identidad del Emprendimiento */}
      <div className="rounded-2xl bg-carbon border border-slateVeil p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="border-b border-slateVeil/50 pb-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-luminous">1. Información Básica</h3>
            <p className="text-xs text-mist">Nombre, categoría y la historia detrás de tu proyecto</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Nombre */}
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
              Nombre del Emprendimiento <span className="text-tealPulse">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Aurora Café Artesanal"
              className={`w-full px-4 py-3 rounded-xl bg-abyss border text-luminous placeholder-mist/40 text-sm focus:outline-none focus:ring-1 transition-all ${
                validationErrors.name
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                  : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
              }`}
            />
            {validationErrors.name && (
              <p className="text-xs text-red-400 mt-1">{validationErrors.name}</p>
            )}
          </div>

          {/* Eslogan */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
              Eslogan / Tagline <span className="text-mist/50 text-[10px]">(Opcional)</span>
            </label>
            <div className="relative">
              <Tag className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-mist/60 pointer-events-none" />
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Ej: Café de especialidad cultivado en las montañas"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-abyss border border-slateVeil text-luminous placeholder-mist/40 text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
              />
            </div>
          </div>

          {/* Categoría */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
              Categoría <span className="text-tealPulse">*</span>
            </label>
            <div className="relative">
              <FolderTree className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-mist/60 pointer-events-none" />
              <select
                {...register('categoryId')}
                disabled={loadingCategories}
                className={`w-full pl-10 pr-4 py-3 rounded-xl bg-abyss border ${categorySchema.safeParse({ categoryId }).success ? 'text-luminous' : 'text-mist'} text-sm focus:outline-none focus:ring-1 transition-all appearance-none cursor-pointer ${
                  categoryErrors.categoryId
                    ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                    : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
                }`}
              >
                <option value="" disabled hidden>Seleccione una categoría</option>
                {loadingCategories ? (
                  <option disabled>Cargando categorías...</option>
                ) : categories.length === 0 ? (
                  <option disabled>No hay categorías disponibles</option>
                ) : (
                  categories.map((cat) => (
                    <option key={cat.id} value={cat.id} className="bg-carbon text-luminous">
                      {cat.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            {categoryErrors.categoryId && (
              <p className="text-xs text-red-400 mt-1">{categoryErrors.categoryId.message}</p>
            )}
          </div>

          {/* Historia / Storytelling */}
          <div className="sm:col-span-2 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                Historia y Propósito (Storytelling) <span className="text-tealPulse">*</span>
              </label>
              <span className="text-[11px] text-mist/60">
                {story.length} / 2000 caracteres
              </span>
            </div>
            <textarea
              rows={5}
              value={story}
              onChange={(e) => setStory(e.target.value)}
              placeholder="Cuéntanos cómo nació tu proyecto, qué te apasiona, qué hace únicos a tus productos y el impacto que buscas generar..."
              maxLength={2000}
              className={`w-full px-4 py-3 rounded-xl bg-abyss border text-luminous placeholder-mist/40 text-sm focus:outline-none focus:ring-1 transition-all leading-relaxed ${
                validationErrors.story
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                  : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
              }`}
            />
            {validationErrors.story && (
              <p className="text-xs text-red-400 mt-1">{validationErrors.story}</p>
            )}
          </div>
        </div>
      </div>

      {/* SECTION 2: Modalidad de Operación & Ubicación */}
      <div className="rounded-2xl bg-carbon border border-slateVeil p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="border-b border-slateVeil/50 pb-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-luminous">2. Modalidad y Ubicación</h3>
            <p className="text-xs text-mist">¿Cómo atiendes a tus clientes?</p>
          </div>
        </div>

        {/* Operating Mode Selector Chips */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setOperatingMode('PHYSICAL')}
            className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
              operatingMode === 'PHYSICAL'
                ? 'bg-electricCyan/10 border-electricCyan text-luminous ring-1 ring-electricCyan'
                : 'bg-abyss border-slateVeil text-mist hover:text-luminous hover:border-slateVeil/80'
            }`}
          >
            <MapPin
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                operatingMode === 'PHYSICAL' ? 'text-electricCyan' : 'text-mist'
              }`}
            />
            <div>
              <p className="font-semibold text-sm">Físico (Punto de Venta)</p>
              <p className="text-xs text-mist/70 mt-0.5">
                Local comercial, tienda o taller con atención al público.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setOperatingMode('DIGITAL')}
            className={`p-4 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
              operatingMode === 'DIGITAL'
                ? 'bg-electricCyan/10 border-electricCyan text-luminous ring-1 ring-electricCyan'
                : 'bg-abyss border-slateVeil text-mist hover:text-luminous hover:border-slateVeil/80'
            }`}
          >
            <Truck
              className={`w-5 h-5 shrink-0 mt-0.5 ${
                operatingMode === 'DIGITAL' ? 'text-electricCyan' : 'text-mist'
              }`}
            />
            <div>
              <p className="font-semibold text-sm">100% Digital / Envíos</p>
              <p className="text-xs text-mist/70 mt-0.5">
                Atención por WhatsApp, redes y despachos a domicilio.
              </p>
            </div>
          </button>
        </div>

        {/* Dynamic Location Fields */}
        <AnimatePresence mode="wait">
          {operatingMode === 'PHYSICAL' ? (
            <motion.div
              key="physical-mode"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Dirección del Local <span className="text-tealPulse">*</span>
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ej: Calle 45 # 12 - 34"
                  className={`w-full px-4 py-3 rounded-xl bg-abyss border text-luminous placeholder-mist/40 text-sm focus:outline-none focus:ring-1 transition-all ${
                    validationErrors.address
                      ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                      : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
                  }`}
                />
                {validationErrors.address && (
                  <p className="text-xs text-red-400 mt-1">{validationErrors.address}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Barrio o Zona <span className="text-mist/50 text-[10px]">(Opcional)</span>
                </label>
                <input
                  type="text"
                  value={neighborhood}
                  onChange={(e) => setNeighborhood(e.target.value)}
                  placeholder="Ej: Chapinero Alto"
                  className="w-full px-4 py-3 rounded-xl bg-abyss border border-slateVeil text-luminous placeholder-mist/40 text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
                />
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="digital-mode"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="pt-2 space-y-1.5"
            >
              <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                Zona de Cobertura / Envíos
              </label>
              <input
                type="text"
                value={shippingCoverage}
                onChange={(e) => setShippingCoverage(e.target.value)}
                placeholder="Ej: Envíos a todo el país / Entregas en zona metropolitana"
                className="w-full px-4 py-3 rounded-xl bg-abyss border border-slateVeil text-luminous placeholder-mist/40 text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* SECTION 3: Contacto Directo */}
      <div className="rounded-2xl bg-carbon border border-slateVeil p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="border-b border-slateVeil/50 pb-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-luminous">3. Canal de Contacto</h3>
            <p className="text-xs text-mist">Donde los clientes te escribirán directamente</p>
          </div>
        </div>

        <div className="space-y-1.5 max-w-md">
          <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
            Número de WhatsApp <span className="text-tealPulse">*</span>
          </label>
          <div className="flex gap-2">
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="px-3 py-3 rounded-xl bg-abyss border border-slateVeil text-luminous text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all shrink-0 cursor-pointer"
            >
              <option value="+57">🇨🇴 +57 (Colombia)</option>
              <option value="+1">🇺🇸 +1 (USA/Canadá)</option>
              <option value="+52">🇲🇽 +52 (México)</option>
              <option value="+34">🇪🇸 +34 (España)</option>
              <option value="+54">🇦🇷 +54 (Argentina)</option>
              <option value="+56">🇨🇱 +56 (Chile)</option>
              <option value="+51">🇵🇪 +51 (Perú)</option>
            </select>

            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="300 123 4567"
              className={`flex-1 px-4 py-3 rounded-xl bg-abyss border text-luminous placeholder-mist/40 text-sm focus:outline-none focus:ring-1 transition-all ${
                validationErrors.phone
                  ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                  : 'border-slateVeil focus:border-electricCyan focus:ring-electricCyan'
              }`}
            />
          </div>
          {validationErrors.phone ? (
            <p className="text-xs text-red-400 mt-1">{validationErrors.phone}</p>
          ) : (
            <p className="text-[11px] text-mist/60 mt-1">
              Formato internacional autogenerado para el enlace wa.me de contacto inmediato.
            </p>
          )}
        </div>
      </div>

      {/* SECTION 4: Identidad Visual (Imágenes) */}
      <div className="rounded-2xl bg-carbon border border-slateVeil p-6 sm:p-8 space-y-6 shadow-xl">
        <div className="border-b border-slateVeil/50 pb-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-slateVeil/60 border border-slateVeil flex items-center justify-center text-tealPulse">
            <ImageIcon className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-luminous">4. Identidad Visual</h3>
            <p className="text-xs text-mist">
              Sube las imágenes que destacarán en el póster del catálogo y tu perfil
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <ImageUploadZone
            label="Logo de la Marca"
            aspectRatio="square"
            description="Proporción 1:1"
            file={logoFile}
            onFileSelect={setLogoFile}
          />

          <ImageUploadZone
            label="Portada Panorámica"
            aspectRatio="video"
            description="Proporción 16:9"
            file={coverFile}
            onFileSelect={setCoverFile}
          />
        </div>
      </div>

      {/* Submit Action */}
      <div className="pt-2">
        <motion.button
          type="submit"
          disabled={isSubmitting}
          whileTap={{ scale: 0.98 }}
          className="w-full py-4 px-6 rounded-2xl bg-electricCyan text-deepInk font-extrabold text-base flex items-center justify-center gap-2.5 shadow-xl shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>
                {submitStep === 'uploading'
                  ? 'Subiendo imágenes a la nube...'
                  : 'Guardando datos del emprendimiento...'}
              </span>
            </>
          ) : (
            <>
              <Sparkles className="w-5 h-5" />
              <span>Enviar Emprendimiento para Revisión</span>
            </>
          )}
        </motion.button>
      </div>
    </form>
  );
}
