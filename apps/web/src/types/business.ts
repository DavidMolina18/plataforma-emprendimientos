export interface Category {
  id: string;
  name: string;
  slug: string;
  created_at?: string | null;
}

export interface Business {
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
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
}

