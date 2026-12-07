import type { z } from 'zod';
import { loginSchema, registerSchema } from '../schemas/auth.schema';
import { createBusinessSchema, updateBusinessSchema } from '../schemas/business.schema';

export type LoginInput = z.infer<typeof loginSchema>;

export type RegisterInput = z.infer<typeof registerSchema>;

export type CreateBusinessInput = z.infer<typeof createBusinessSchema>;
export type UpdateBusinessInput = z.infer<typeof updateBusinessSchema>;
export type Business = import('./supabase').Tables<'businesses'>;

/** Safe projection shared by public details, owner analytics, and uploads. */
export type BusinessGalleryImage = Pick<
  import('./supabase').Tables<'business_gallery'>,
  'id' | 'image_url' | 'caption' | 'display_order'
>;

export interface BusinessAnalytics {
  /** Omitted when historical metrics are unavailable; never an invented zero. */
  views_count?: number;
  /** Raw CTA events, not unique visitors or conversations. */
  total_whatsapp_clicks?: number;
  gallery: BusinessGalleryImage[];
}
