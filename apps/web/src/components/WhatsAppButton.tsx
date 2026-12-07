'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { trackTelemetry, type TelemetryEvent } from '../lib/telemetry';

interface WhatsAppButtonProps {
  whatsapp: string;
  businessName: string;
  businessId?: string;
  className?: string;
  label?: string;
  source?: string;
}

export function WhatsAppButton({
  ...props
}: WhatsAppButtonProps) {
  const reducedMotion = useReducedMotion();
  return <WhatsAppAnchor {...props} reducedMotion={Boolean(reducedMotion)} />;
}

export function WhatsAppAnchor({
  whatsapp,
  businessName,
  businessId,
  className = '',
  label = 'Contactar por WhatsApp',
  source = 'web', reducedMotion = false, track = trackTelemetry,
}: WhatsAppButtonProps & { reducedMotion?: boolean; track?: (event: TelemetryEvent) => void }) {
  // Clean phone number: remove '+' and non-digits for wa.me link
  const cleanNumber = whatsapp.replace(/[^\d]/g, '');
  const message = encodeURIComponent(
    `¡Hola! Vi su emprendimiento "${businessName}" en la plataforma y me gustaría conocer más información.`
  );
  const whatsappUrl = `https://wa.me/${cleanNumber}?text=${message}`;

  return (
    <motion.a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        if (businessId) track({ businessId, eventType: 'whatsapp_click', source });
      }}
      whileHover={reducedMotion ? undefined : { scale: 1.02 }}
      whileTap={reducedMotion ? undefined : { scale: 0.96 }}
      className={`inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-electricCyan text-deepInk font-bold text-base shadow-lg shadow-electricCyan/20 hover:shadow-electricCyan/35 transition-all duration-300 cursor-pointer ${className}`}
    >
      <MessageCircle className="w-5 h-5 fill-current" />
      <span>{label}</span>
    </motion.a>
  );
}
