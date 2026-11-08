import type { ApiResponse, Business } from '../types/business';

const API_BASE =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000';

export async function fetchApprovedBusinesses(categoryId?: string): Promise<Business[]> {
  try {
    const url = new URL(`${API_BASE}/api/v1/businesses`);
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
    const response = await fetch(`${API_BASE}/api/v1/businesses/${encodeURIComponent(slug)}`, {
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

