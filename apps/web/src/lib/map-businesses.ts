import { z } from 'zod';
import { API_BASE } from './api';
import { dropMetadataShape } from './business-drops';
import { hoursMetadataShape } from './business-hours';

export const mapBusinessSchema = z.preprocess((input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  // Preserve legacy RPC aliases at the boundary; canonical values (including null) win.
  return {
    ...input,
    logo_image: 'logo_image' in input ? input.logo_image : 'logo_url' in input ? input.logo_url : undefined,
    cover_image: 'cover_image' in input ? input.cover_image : 'cover_url' in input ? input.cover_url : undefined,
  };
}, z.object({
  ...hoursMetadataShape,
  ...dropMetadataShape,
  distance_meters: z.number().finite().nonnegative().nullable().optional(),
  id: z.string(), name: z.string(), slug: z.string(), tagline: z.string().nullable(),
  logo_image: z.string().nullable(), cover_image: z.string().nullable(),
  modality: z.enum(['PHYSICAL', 'HYBRID', 'ONLINE']), address: z.string().nullable(),
  delivery_zones: z.array(z.string()), category_id: z.string(),
  category_name: z.string(), category_slug: z.string(),
  lng: z.number().finite().min(-180).max(180), lat: z.number().finite().min(-90).max(90),
}));

export type MapBusiness = z.infer<typeof mapBusinessSchema>;
export interface MapBounds { minLng: number; minLat: number; maxLng: number; maxLat: number }
export interface DiscoveryFilters { categoryId: string | null; search: string; dropsOnly?: boolean }

/** Split wrapped viewports rather than sending inverted bounds to the API. */
export function normalizeMapBounds(bounds: MapBounds): MapBounds[] {
  const { minLng, maxLng, minLat, maxLat } = bounds;
  if (![minLng, maxLng, minLat, maxLat].every(Number.isFinite) || minLat > maxLat) {
    throw new Error('Los límites del mapa no son válidos.');
  }
  const latitude = { minLat: Math.max(-90, Math.min(90, minLat)), maxLat: Math.max(-90, Math.min(90, maxLat)) };
  if (maxLng - minLng >= 360) return [{ minLng: -180, maxLng: 180, ...latitude }];
  const wrap = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;
  const west = wrap(minLng);
  const east = maxLng === 180 ? 180 : wrap(maxLng);
  return west <= east ? [{ minLng: west, maxLng: east, ...latitude }] : [
    { minLng: west, maxLng: 180, ...latitude }, { minLng: -180, maxLng: east, ...latitude },
  ];
}

export function mapQuery(bounds: MapBounds, filters: DiscoveryFilters): string {
  const params = new URLSearchParams();
  for (const key of ['minLng', 'minLat', 'maxLng', 'maxLat'] as const) params.set(key, String(bounds[key]));
  if (filters.categoryId) params.set('categoryId', filters.categoryId);
  if (filters.search.trim()) params.set('search', filters.search.trim());
  return params.toString();
}

export async function fetchMapBusinesses(
  bounds: MapBounds, filters: DiscoveryFilters, signal: AbortSignal, send: typeof fetch = fetch,
): Promise<MapBusiness[]> {
  const parts = await Promise.all(normalizeMapBounds(bounds).map(async (box) => {
    const response = await send(`${API_BASE}/businesses/map?${mapQuery(box, filters)}`, {
      signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' },
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new Error(`No fue posible explorar esta zona (${response.status}).`);
    const parsed = z.object({ success: z.literal(true), data: z.array(mapBusinessSchema) }).safeParse(body);
    if (!parsed.success) throw new Error('El servidor devolvió datos del mapa no válidos.');
    return parsed.data.data;
  }));
  return Array.from(new Map(parts.flat().map((row) => [row.id, row])).values());
}
