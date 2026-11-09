import { z } from 'zod';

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
});
