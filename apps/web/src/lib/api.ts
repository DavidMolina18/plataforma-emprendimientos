import type { ApiResponse, Business, Category } from '../types/business';

const RAW_API_URL =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000';

// Ensure base URL always points to /api/v1 without duplicated segments
export const API_BASE = RAW_API_URL.replace(/\/+$/, '').endsWith('/api/v1')
  ? RAW_API_URL.replace(/\/+$/, '')
  : `${RAW_API_URL.replace(/\/+$/, '')}/api/v1`;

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
