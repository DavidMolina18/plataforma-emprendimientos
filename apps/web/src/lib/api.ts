import type { ApiResponse, Business, Category } from '../types/business';
import type { AdminBusiness, BusinessStatus, ModerationDecision } from '../types/business';
import { z } from 'zod';

const RAW_API_URL =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000';

// Ensure base URL always points to /api/v1 without duplicated segments
export const API_BASE = RAW_API_URL.replace(/\/+$/, '').endsWith('/api/v1')
  ? RAW_API_URL.replace(/\/+$/, '')
  : `${RAW_API_URL.replace(/\/+$/, '')}/api/v1`;

const moderationBusinessSchema = z.object({
  id: z.string(), name: z.string(), slug: z.string(), tagline: z.string(),
  story: z.string(), whatsapp: z.string(), category_id: z.string(),
  logo_image: z.string().nullable(), cover_image: z.string().nullable(),
  views_count: z.number().nullable(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).nullable(),
  address: z.string().nullable().optional(), instagram_url: z.string().nullable().optional(),
  created_at: z.string().nullable(), updated_at: z.string().nullable(),
  latitude: z.number().nullable().optional(), longitude: z.number().nullable().optional(),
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
      next: { revalidate: 30 },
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

export async function fetchBusinessBySlug(slug: string): Promise<Business | null> {
  try {
    const response = await fetch(`${API_BASE}/businesses/${encodeURIComponent(slug)}`, {
      next: { revalidate: 15 },
      headers: {
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`Failed to fetch business ${slug}: ${response.status}`);
    }

    const json = (await response.json()) as ApiResponse<Business>;
    return json.data ?? null;
  } catch (error) {
    console.error(`Error in fetchBusinessBySlug(${slug}):`, error);
    return null;
  }
}

export async function fetchMyBusiness(token: string): Promise<Business | null> {
  try {
    const response = await fetch(`${API_BASE}/businesses/me`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error(`Failed to fetch my business: ${response.status}`);
    }

    const json = (await response.json()) as ApiResponse<Business | null>;
    return json.data ?? null;
  } catch (error) {
    console.error('Error in fetchMyBusiness:', error);
    return null;
  }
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
      data: json.data,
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
      data: json.data,
    };
  } catch (error) {
    console.error('Error updating business:', error);
    return {
      success: false,
      error: 'Error de conexión con el servidor.',
    };
  }
}
