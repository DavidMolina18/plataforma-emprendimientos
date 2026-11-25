import { z } from 'zod';
import { API_BASE } from './api';
import type { Business } from '../types/business';
import type { DiscoveryFilters, MapBusiness } from './map-businesses';

export type UserLocation = { lat: number; lng: number };
export type NearbyRadius = 1 | 3 | 5 | null;
export type NearbyQuery = DiscoveryFilters & { location: UserLocation; radiusKm: NearbyRadius };
const businessSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), slug: z.string().min(1),
  tagline: z.string(), story: z.string(), whatsapp: z.string(), category_id: z.string(),
  logo_image: z.string().nullable(), cover_image: z.string().nullable(),
  views_count: z.number().nullable(), status: z.literal('APPROVED'),
  created_at: z.string().nullable(), updated_at: z.string().nullable(),
  category: z.object({ id: z.string(), name: z.string(), slug: z.string() }),
  modality: z.enum(['PHYSICAL', 'HYBRID']),
  latitude: z.number().finite().min(-90).max(90), longitude: z.number().finite().min(-180).max(180),
  address: z.string().nullable().optional(), delivery_zones: z.array(z.string()).optional(),
  distance_meters: z.number().finite().nonnegative().nullable().optional(),
});

export function nearbyQuery(query: NearbyQuery): string {
  const params = new URLSearchParams({ lat: String(query.location.lat), lng: String(query.location.lng) });
  if (query.radiusKm !== null) params.set('radiusKm', String(query.radiusKm));
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.search.trim()) params.set('search', query.search.trim());
  return params.toString();
}

export async function fetchNearbyBusinesses(query: NearbyQuery, signal: AbortSignal, send: typeof fetch = fetch): Promise<Business[]> {
  const response = await send(`${API_BASE}/businesses/nearby?${nearbyQuery(query)}`, {
    signal, credentials: 'omit', headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`No se pudieron cargar los emprendimientos cercanos (${response.status}).`);
  let body: unknown;
  try { body = await response.json(); }
  catch { throw new Error('La respuesta de emprendimientos cercanos no es compatible con el catálogo.'); }
  const parsed = z.object({ success: z.literal(true), data: z.array(businessSchema) }).safeParse(body);
  if (!parsed.success) throw new Error('La respuesta de emprendimientos cercanos no es compatible con el catálogo.');
  return parsed.data.data.sort((a, b) => (a.distance_meters ?? Infinity) - (b.distance_meters ?? Infinity));
}

/** Only validated spatial catalog rows enter the map's existing publication path. */
export function nearbyMapRows(rows: Business[]): MapBusiness[] {
  return rows.map((input) => {
    const row = businessSchema.parse(input);
    return { id: row.id, name: row.name, slug: row.slug, tagline: row.tagline,
      logo_image: row.logo_image, cover_image: row.cover_image, modality: row.modality,
      address: row.address ?? null, delivery_zones: row.delivery_zones ?? [],
      category_id: row.category_id, category_name: row.category.name, category_slug: row.category.slug,
      lat: row.latitude, lng: row.longitude, distance_meters: row.distance_meters };
  });
}
