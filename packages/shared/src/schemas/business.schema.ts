import { z } from 'zod';

export const businessModalitySchema = z.enum(['PHYSICAL', 'HYBRID', 'ONLINE']);

export const createBusinessSchema = z.object({
  name: z.string().min(2).max(120),
  tagline: z.string().min(2).max(160).optional(),
  story: z.string().min(10).max(2000),
  whatsapp: z
    .string()
    .regex(/^\+[1-9]\d{7,14}$/, "WhatsApp number must be in E.164 format, e.g. '+14155552671'"),
  categoryId: z.string().min(1, 'Debes seleccionar una categoría').uuid(),
  logoUrl: z.string().url().optional().nullable(),
  coverUrl: z.string().url().optional().nullable(),
  address: z.string().max(255).optional().nullable(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  deliveryZones: z.array(z.string()).default([]),
  modality: businessModalitySchema.default('PHYSICAL'),
});

// Reapply the default explicitly after making editable fields optional.
export const updateBusinessSchema = createBusinessSchema.partial().extend({
  deliveryZones: createBusinessSchema.shape.deliveryZones,
  modality: businessModalitySchema.optional(),
});
