import type { ApiResponse, Business, Category } from '../types/business';
import type { AdminBusiness, BusinessStatus, ModerationDecision } from '../types/business';
import type { BusinessAnalytics, BusinessGalleryImage } from '../types/business';
import { z } from 'zod';
import { dropMetadataShape } from './business-drops';
import { hoursMetadataShape, openingHoursSchema, type OpeningHours } from './business-hours';
import { trackTelemetry } from './telemetry';

const RAW_API_URL =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000';

// Ensure base URL always points to /api/v1 without duplicated segments
export const API_BASE = RAW_API_URL.replace(/\/+$/, '').endsWith('/api/v1')
  ? RAW_API_URL.replace(/\/+$/, '')
  : `${RAW_API_URL.replace(/\/+$/, '')}/api/v1`;

/** Best effort only: this must never interrupt the anchor's default navigation. */
export function trackWhatsappClick(businessId: string, send: typeof fetch = fetch): void {
  trackTelemetry({ businessId, eventType: 'whatsapp_click', source: 'web' }, { fetch: send });
}

const moderationBusinessSchema = z.object({
  ...hoursMetadataShape,
  id: z.string(), name: z.string(), slug: z.string(), tagline: z.string(),
  story: z.string(), whatsapp: z.string(), category_id: z.string(),
  logo_image: z.string().nullable(), cover_image: z.string().nullable(),
  views_count: z.number().nullable(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).nullable(),
  address: z.string().nullable().optional(), instagram_url: z.string().nullable().optional(),
  created_at: z.string().nullable(), updated_at: z.string().nullable(),
  latitude: z.number().nullable().optional(), longitude: z.number().nullable().optional(),
  modality: z.enum(['PHYSICAL', 'HYBRID', 'ONLINE']).default('PHYSICAL'),
  delivery_zones: z.array(z.string()).default([]),
  owner_id: z.string(),
  category: z.object({ id: z.string(), name: z.string(), slug: z.string() }).nullable().optional(),
});
const adminBusinessSchema = moderationBusinessSchema.extend({
  owner: z.object({ name: z.string(), email: z.string() }).nullable(),
});

async function moderationRequest<T>(
  path: string, token: string, schema: z.ZodType<T>, init: RequestInit,
): Promise<T> {
  if (!token) throw new Error('La sesión no está disponible. Inicia sesión de nuevo.');
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: 'no-store',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const envelope: unknown = await response.json().catch(() => null);
  const parsed = z.object({ success: z.boolean(), error: z.string().optional(), message: z.string().optional(), data: z.unknown().optional() }).safeParse(envelope);
  if (!response.ok || !parsed.success || !parsed.data.success) {
    const message = parsed.success ? parsed.data.error || parsed.data.message : undefined;
    throw new Error(message || `No fue posible completar la solicitud (${response.status}).`);
  }
  const data = schema.safeParse(parsed.data.data);
  if (!data.success) throw new Error('El servidor devolvió datos de moderación no válidos.');
  return data.data;
}

export function fetchAdminBusinesses(status: BusinessStatus, token: string, signal?: AbortSignal): Promise<AdminBusiness[]> {
  return moderationRequest(`/businesses?status=${encodeURIComponent(status)}`, token, z.array(adminBusinessSchema), { signal });
}

export function updateBusinessStatus(id: string, status: ModerationDecision, token: string, signal?: AbortSignal): Promise<Omit<AdminBusiness, 'owner'>> {
  return moderationRequest(`/businesses/${encodeURIComponent(id)}/status`, token, moderationBusinessSchema, {
    method: 'PATCH', body: JSON.stringify({ status }), signal,
  });
}

export async function fetchApprovedBusinesses(categoryId?: string): Promise<Business[]> {
  try {
    const url = new URL(`${API_BASE}/businesses`);
    if (categoryId && categoryId !== 'all') {
      url.searchParams.set('categoryId', categoryId);
    }

    const response = await fetch(url.toString(), {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch businesses: ${response.status}`);
    }

    const json = (await response.json()) as ApiResponse<Business[]>;
    return json.data ?? [];
  } catch (error) {
    console.error('Error in fetchApprovedBusinesses:', error);
    return [];
  }
}

export async function fetchBusinessBySlug(slug: string, send: typeof fetch = fetch): Promise<Business | null> {
  const response = await send(`${API_BASE}/businesses/${encodeURIComponent(slug)}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  // Only the API's actual absence response may select the route's not-found UI.
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Failed to fetch business: ${response.status}`);
  const result = z.object({
    success: z.literal(true), data: publicBusinessSchema,
  }).safeParse(await response.json().catch(() => null));
  if (!result.success) throw new Error('Invalid business detail response');
  return result.data.data;
}

export function fetchMyBusiness(token: string, signal?: AbortSignal): Promise<Business | null> {
  return ownerRequest('/businesses/me', token, moderationBusinessSchema.nullable(), { signal });
}

/** The hours endpoint returns only the persisted field, never a complete business. */
export async function updateBusinessHours(id: string, openingHours: OpeningHours, token: string, signal?: AbortSignal): Promise<{ opening_hours: OpeningHours }> {
  const opening_hours = openingHoursSchema.parse(openingHours);
  try { return await ownerRequest(`/businesses/${encodeURIComponent(id)}/hours`, token,
    z.object({ opening_hours: openingHoursSchema }), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opening_hours }), signal,
    }); } catch (error) {
    if (error instanceof OwnerApiError && [404, 409, 413].includes(error.status)) {
      throw new OwnerApiError(error.status, 'No fue posible guardar el horario de este emprendimiento. Actualiza los datos antes de reintentar.');
    }
    throw error;
  }
}

const galleryImageSchema = z.object({
  id: z.string().uuid(), image_url: z.string().url(), caption: z.string().max(200).nullable(),
  display_order: z.number().int().min(0).max(4),
});
const publicBusinessSchema = moderationBusinessSchema.omit({ owner_id: true }).extend({
  ...dropMetadataShape,
  status: z.literal('APPROVED'),
  gallery: z.array(galleryImageSchema).max(5).nullish().transform((gallery) => gallery ?? []),
});
const analyticsSchema = z.object({
  views_count: z.number().finite().nonnegative().optional(),
  total_whatsapp_clicks: z.number().finite().nonnegative().optional(),
  gallery: z.array(galleryImageSchema).max(5),
});

export class OwnerApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function ownerRequest<T>(path: string, token: string, schema: z.ZodType<T>, init: RequestInit): Promise<T> {
  if (!token) throw new OwnerApiError(401, 'La sesión no está disponible. Inicia sesión de nuevo.');
  const response = await fetch(`${API_BASE}${path}`, {
    ...init, cache: 'no-store', credentials: 'omit',
    // Do not set Content-Type: the browser must generate the multipart boundary.
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...init.headers },
  });
  const envelope = z.object({ success: z.boolean(), data: z.unknown().optional() }).safeParse(await response.json().catch(() => null));
  if (!response.ok || !envelope.success || !envelope.data.success) {
    const messages: Record<number, string> = {
      401: 'La sesión venció. Inicia sesión de nuevo.',
      403: 'No tienes permiso para realizar esta operación.',
      404: 'El emprendimiento o la imagen ya no están disponibles para tu cuenta.',
      409: 'La galería alcanzó su límite o tiene una limpieza pendiente. Actualiza los datos.',
      413: 'La imagen supera el máximo de 5 MiB.',
      400: 'Revisa los datos antes de intentarlo de nuevo.',
    };
    throw new OwnerApiError(response.status, messages[response.status] || 'No fue posible completar la operación. Actualiza los datos; si el problema persiste, solicita asistencia.');
  }
  const result = schema.safeParse(envelope.data.data);
  if (!result.success) throw new OwnerApiError(502, 'El servidor devolvió datos no válidos. Intenta actualizar de nuevo.');
  return result.data;
}

export function fetchBusinessAnalytics(token: string, signal?: AbortSignal): Promise<BusinessAnalytics | null> {
  return ownerRequest('/businesses/me/analytics', token, analyticsSchema.nullable(), { signal });
}

export function uploadGalleryImage(businessId: string, file: File, caption: string, token: string, signal?: AbortSignal): Promise<BusinessGalleryImage> {
  const body = new FormData();
  body.append('image', file);
  if (caption.trim()) body.append('caption', caption.trim());
  return ownerRequest(`/businesses/${encodeURIComponent(businessId)}/gallery`, token, galleryImageSchema, { method: 'POST', body, signal });
}

export function deleteGalleryImage(businessId: string, imageId: string, token: string, signal?: AbortSignal): Promise<{ id: string }> {
  return ownerRequest(`/businesses/${encodeURIComponent(businessId)}/gallery/${encodeURIComponent(imageId)}`, token,
    z.object({ id: z.string().uuid() }), { method: 'DELETE', signal });
}

export async function fetchCategories(): Promise<Category[]> {
  try {
    const response = await fetch(`${API_BASE}/categories`, {
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.ok) {
      const json = (await response.json()) as ApiResponse<Category[]>;
      if (json.data && json.data.length > 0) {
        return json.data;
      }
    }

    // Fallback: extract distinct categories from approved businesses if standalone route is unavailable
    const businesses = await fetchApprovedBusinesses();
    const map = new Map<string, Category>();
    businesses.forEach((b) => {
      if (b.category?.id) {
        map.set(b.category.id, b.category);
      }
    });
    return Array.from(map.values());
  } catch (error) {
    console.error('Error in fetchCategories:', error);
    return [];
  }
}

export async function uploadBusinessImages(
  logoFile?: File | null,
  coverFile?: File | null,
  token?: string
): Promise<{ logoUrl?: string; coverUrl?: string }> {
  const formData = new FormData();
  if (logoFile) formData.append('logo', logoFile);
  if (coverFile) formData.append('cover', coverFile);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/businesses/upload`, {
    method: 'POST',
    headers,
    body: formData,
  });

  const json = await response.json();
  if (!response.ok || !json.success) {
    throw new Error(json.message || 'Error al subir las imágenes');
  }

  return json.data ?? {};
}

export interface CreateBusinessPayload {
  modality?: 'PHYSICAL' | 'HYBRID' | 'ONLINE';
  latitude?: number | null;
  longitude?: number | null;
  deliveryZones?: string[];
  name: string;
  tagline?: string;
  story: string;
  whatsapp: string;
  categoryId: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  address?: string | null;
}

export async function createBusiness(
  payload: CreateBusinessPayload,
  token: string
): Promise<{ success: boolean; data?: Business; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/businesses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const json = await response.json();
    if (!response.ok || !json.success) {
      return {
        success: false,
        error: json.message || 'No fue posible registrar el emprendimiento.',
      };
    }

    return {
      success: true,
      data: moderationBusinessSchema.parse(json.data),
    };
  } catch (error) {
    console.error('Error creating business:', error);
    return {
      success: false,
      error: 'Error de conexión con el servidor.',
    };
  }
}

export async function updateMyBusiness(
  payload: Partial<CreateBusinessPayload>,
  token: string
): Promise<{ success: boolean; data?: Business; error?: string }> {
  try {
    const response = await fetch(`${API_BASE}/businesses/me`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const json = await response.json();
    if (!response.ok || !json.success) {
      return {
        success: false,
        error: json.message || 'No fue posible actualizar el emprendimiento.',
      };
    }

    return {
      success: true,
      data: moderationBusinessSchema.parse(json.data),
    };
  } catch (error) {
    console.error('Error updating business:', error);
    return {
      success: false,
      error: 'Error de conexión con el servidor.',
    };
  }
}

/** JSON owner mutation for the explicitly selected business, never implicit /me selection. */
export function updateBusinessLocation(id: string, payload: Partial<CreateBusinessPayload>, token: string, signal?: AbortSignal): Promise<Business> {
  return ownerRequest(`/businesses/${encodeURIComponent(id)}`, token, moderationBusinessSchema, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal,
  });
}
