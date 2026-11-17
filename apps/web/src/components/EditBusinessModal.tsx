'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import type { Business } from '../types/business';
import { updateMyBusiness } from '../lib/api';
import { storedSpatialPayload } from './business-location';

interface EditBusinessModalProps {
  isOpen: boolean;
  onClose: () => void;
  business: Business;
  token: string;
  onUpdated: (updated: Business) => void;
}

export function EditBusinessModal({
  isOpen,
  onClose,
  business,
  token,
  onUpdated,
}: EditBusinessModalProps) {
  const [name, setName] = useState(business.name);
  const [tagline, setTagline] = useState(business.tagline || '');
  const [story, setStory] = useState(business.story || '');
  const [whatsapp, setWhatsapp] = useState(business.whatsapp || '');
  const [address, setAddress] = useState(business.address || '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (business) {
      setName(business.name);
      setTagline(business.tagline || '');
      setStory(business.story || '');
      setWhatsapp(business.whatsapp || '');
      setAddress(business.address || '');
    }
  }, [business]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('El nombre no puede estar vacío.');
      return;
    }
    if (!story.trim() || story.length < 10) {
      setErrorMessage('La historia debe tener al menos 10 caracteres.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await updateMyBusiness(
        {
          ...storedSpatialPayload(business),
          name: name.trim(),
          tagline: tagline.trim() || undefined,
          story: story.trim(),
          whatsapp: whatsapp.trim(),
          address: address.trim() || null,
        },
        token
      );

      if (res.success && res.data) {
        onUpdated(res.data);
        onClose();
      } else {
        setErrorMessage(res.error || 'Error al actualizar el emprendimiento');
      }
    } catch (err: unknown) {
      console.error('Error updating business:', err);
      setErrorMessage('Ocurrió un error inesperado');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-abyss/85 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="relative w-full max-w-xl rounded-2xl bg-carbon border border-slateVeil p-6 sm:p-8 shadow-2xl z-10 overflow-hidden my-8 max-h-[90vh] overflow-y-auto"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 p-2 rounded-lg text-mist hover:text-luminous hover:bg-slateVeil/50 transition-colors"
              aria-label="Cerrar modal"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="mb-6 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slateVeil/50 border border-slateVeil flex items-center justify-center text-tealPulse">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-luminous">Editar Emprendimiento</h2>
                <p className="text-xs text-mist">Actualiza la información de tu marca</p>
              </div>
            </div>

            {errorMessage && (
              <div className="mb-4 flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Name */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Nombre del Emprendimiento
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-luminous text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
                  required
                />
              </div>

              {/* Tagline */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Eslogan / Tagline
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-luminous text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
                />
              </div>

              {/* WhatsApp */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Número de WhatsApp
                </label>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-luminous text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
                  required
                />
              </div>

              {/* Address / Modality */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Dirección o Zona de Cobertura
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-luminous text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all"
                />
              </div>

              {/* Story */}
              <div className="space-y-1">
                <label className="block text-xs font-semibold uppercase tracking-wider text-mist">
                  Historia / Storytelling
                </label>
                <textarea
                  rows={4}
                  value={story}
                  onChange={(e) => setStory(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-luminous text-sm focus:outline-none focus:border-electricCyan focus:ring-1 focus:ring-electricCyan transition-all leading-relaxed"
                  required
                />
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-4 py-2.5 rounded-xl bg-abyss border border-slateVeil text-mist hover:text-luminous text-sm font-medium transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-electricCyan text-deepInk text-sm font-bold shadow-md shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <span>Guardar Cambios</span>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
