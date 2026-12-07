import { z } from 'zod';
import { API_BASE } from './api';
import { dropMetadataShape, normalizeDropMetadata } from './business-drops';
import { hoursMetadataShape } from './business-hours';
import type { DiscoveryFilters, MapBusiness } from './map-businesses';

export type UserLocation = { lat: number; lng: number };
export type NearbyRadius = 1 | 3 | 5 | null;
export type NearbyQuery = DiscoveryFilters & { location: UserLocation; radiusKm: NearbyRadius };
const presentationText = z.string().nullish().transform((value) => value ?? '');
const nullableText = z.string().nullish().transform((value) => value ?? null);

/** The nearby RPC is a flat public projection, not a business detail response. */
export const nearbyBusinessSchema = z.object({
  ...hoursMetadataShape,
  ...dropMetadataShape,
  id: z.string().trim().min(1), name: z.string().trim().min(1), slug: z.string().trim().min(1),
  tagline: presentationText, logo_image: nullableText, cover_image: nullableText,
  category_id: z.string().min(1).nullish().transform((value) => value ?? null),
  category_name: presentationText, category_slug: presentationText,
  modality: z.enum(['PHYSICAL', 'HYBRID']),
  lat: z.number().finite().min(-90).max(90), lng: z.number().finite().min(-180).max(180),
  address: nullableText, delivery_zones: z.array(z.string()).nullish().transform((value) => value ?? []),
  distance_meters: z.number().finite().nonnegative().nullable().optional(),
}).transform((row) => ({
  ...row, latitude: row.lat, longitude: row.lng,
  category: row.category_id === null ? null : {
    id: row.category_id, name: row.category_name, slug: row.category_slug,
  },
}));
export type NearbyBusiness = z.infer<typeof nearbyBusinessSchema>;

export function nearbyQuery(query: NearbyQuery): string {
  const params = new URLSearchParams({ lat: String(query.location.lat), lng: String(query.location.lng) });
  if (query.radiusKm !== null) params.set('radiusKm', String(query.radiusKm));
  if (query.categoryId) params.set('categoryId', query.categoryId);
  if (query.search.trim()) params.set('search', query.search.trim());
  return params.toString();
}

export async function fetchNearbyBusinesses(query: NearbyQuery, signal: AbortSignal, send: typeof fetch = fetch): Promise<NearbyBusiness[]> {
  const response = await send(`${API_BASE}/businesses/nearby?${nearbyQuery(query)}`, {
    signal, cache: 'no-store', credentials: 'omit', headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`No se pudieron cargar los emprendimientos cercanos (${response.status}).`);
  let body: unknown;
  try { body = await response.json(); }
  catch { throw new Error('La respuesta de emprendimientos cercanos no es compatible con el catálogo.'); }
  const parsed = z.object({ success: z.literal(true), data: z.array(nearbyBusinessSchema) }).safeParse(body);
  if (!parsed.success) throw new Error('La respuesta de emprendimientos cercanos no es compatible con el catálogo.');
  return parsed.data.data.sort((a, b) => (a.distance_meters ?? Infinity) - (b.distance_meters ?? Infinity));
}

/** Only validated spatial catalog rows enter the map's existing publication path. */
export function nearbyMapRows(rows: NearbyBusiness[]): MapBusiness[] {
  return rows.map((row) => ({
    id: row.id, name: row.name, slug: row.slug, tagline: row.tagline,
    logo_image: row.logo_image, cover_image: row.cover_image, modality: row.modality,
    address: row.address, delivery_zones: row.delivery_zones,
    category_id: row.category_id ?? '', category_name: row.category_name, category_slug: row.category_slug,
    lat: row.lat, lng: row.lng, distance_meters: row.distance_meters,
    ...(row.opening_hours === undefined ? {} : { opening_hours: row.opening_hours }),
    ...(row.is_open_now === undefined ? {} : { is_open_now: row.is_open_now }),
    ...normalizeDropMetadata(row),
  }));
}
