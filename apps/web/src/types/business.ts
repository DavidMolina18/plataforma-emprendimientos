import type { BusinessGalleryImage } from '@plataforma/shared';
import type { DropMetadata } from '../lib/business-drops';
import type { HoursMetadata } from '../lib/business-hours';
export type { BusinessAnalytics, BusinessGalleryImage } from '@plataforma/shared';

export interface Category {
  id: string;
  name: string;
  slug: string;
  created_at?: string | null;
}

export interface Business extends DropMetadata, HoursMetadata {
  distance_meters?: number | null;
  modality?: 'PHYSICAL' | 'HYBRID' | 'ONLINE';
  latitude?: number | null;
  longitude?: number | null;
  delivery_zones?: string[];
  id: string;
  name: string;
  slug: string;
  tagline: string;
  story: string;
  whatsapp: string;
  category_id: string;
  logo_image: string | null;
  cover_image: string | null;
  views_count: number | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  address?: string | null;
  instagram_url?: string | null;
  created_at: string | null;
  updated_at: string | null;
  category?: Category | null;
  gallery?: BusinessGalleryImage[];
}

/** Public cards need presentation data, not a full business detail/contact record. */
export type CatalogBusiness = DropMetadata & HoursMetadata & Pick<Business,
  'id' | 'name' | 'slug' | 'tagline' | 'logo_image' | 'cover_image' | 'category' | 'distance_meters'
  | 'modality' | 'latitude' | 'longitude' | 'address'> & Partial<Pick<Business, 'whatsapp'>>;

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
}

export type BusinessStatus = NonNullable<Business['status']>;
export type ModerationDecision = Exclude<BusinessStatus, 'PENDING'>;

/** Private contract: never use this type for public listing responses. */
export interface AdminBusiness extends Business {
  owner_id: string;
  owner: { name: string; email: string } | null;
}
