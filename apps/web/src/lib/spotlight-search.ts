import { z } from 'zod';
import { API_BASE } from './api';

const slugSchema = z.string().trim().min(1).refine((value) => {
  try { encodeURIComponent(value); return true; } catch { return false; }
});
export const spotlightCategorySchema = z.object({
  id: z.string().trim().min(1), name: z.string().trim().min(1), slug: slugSchema,
});
export type SpotlightCategory = z.infer<typeof spotlightCategorySchema>;
export type SpotlightBusiness = {
  name: string; slug: string; tagline: string; logo_image: string | null;
  modality?: 'PHYSICAL' | 'HYBRID' | 'ONLINE'; category?: SpotlightCategory;
};
export type SpotlightResults = { businesses: SpotlightBusiness[]; categories: SpotlightCategory[] };
export type SpotlightState = SpotlightResults & { loading: boolean; error: string | null };
export const emptySpotlight = (): SpotlightState => ({ businesses: [], categories: [], loading: false, error: null });
export const validSearch = (query: string) => query.trim().length >= 2 && query.trim().length <= 80;

export function safeSpotlightImage(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function businessSearchHref(slug: string): string {
  // Dot segments are normalized by browsers even when percent encoded.
  if (!slug.trim() || slug === '.' || slug === '..') throw new Error('Invalid business slug');
  return `/emprendimientos/${encodeURIComponent(slug)}`;
}
export const categorySearchHref = (slug: string) => `/?category=${encodeURIComponent(slug)}`;

export function parseSpotlight(value: unknown): SpotlightResults {
  const envelope = z.object({ success: z.literal(true), data: z.object({
    businesses: z.array(z.unknown()), categories: z.array(z.unknown()),
  }) }).parse(value);
  const businesses: SpotlightBusiness[] = [];
  for (const value of envelope.data.businesses) {
    const row = z.object({ name: z.string().trim().min(1), slug: slugSchema }).passthrough().safeParse(value);
    if (!row.success || row.data.slug === '.' || row.data.slug === '..') continue;
    const category = spotlightCategorySchema.safeParse(row.data.category);
    const modality = z.enum(['PHYSICAL', 'HYBRID', 'ONLINE']).safeParse(row.data.modality);
    businesses.push({
      name: row.data.name, slug: row.data.slug,
      tagline: typeof row.data.tagline === 'string' ? row.data.tagline : '',
      logo_image: safeSpotlightImage(row.data.logo_image),
      ...(category.success ? { category: category.data } : {}),
      ...(modality.success ? { modality: modality.data } : {}),
    });
  }
  return { businesses, categories: envelope.data.categories.flatMap((value) => {
    const row = spotlightCategorySchema.safeParse(value);
    return row.success ? [row.data] : [];
  }) };
}

/** Each input edit revokes ownership before the next debounce or body read completes. */
export function createSpotlightSearch(publish: (state: SpotlightState) => void, options: {
  send?: typeof fetch;
  schedule?: (callback: () => void, delay: number) => ReturnType<typeof setTimeout>;
  unschedule?: (timer: ReturnType<typeof setTimeout>) => void;
} = {}) {
  const schedule = options.schedule ?? ((callback: () => void, delay: number) => globalThis.setTimeout(callback, delay));
  const unschedule = options.unschedule ?? ((timer: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(timer));
  const send: typeof fetch = options.send ?? ((...args) => globalThis.fetch(...args));
  let generation = 0;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  const invalidate = () => {
    generation++;
    if (timer !== undefined) unschedule(timer);
    timer = undefined;
    controller?.abort();
  };
  return {
    update(value: string) {
      invalidate();
      if (disposed) return;
      publish(emptySpotlight());
      const query = value.trim();
      if (!validSearch(query)) return;
      const current = generation;
      controller = new AbortController();
      const signal = controller.signal;
      const owns = () => !disposed && current === generation && !signal.aborted;
      publish({ ...emptySpotlight(), loading: true });
      timer = schedule(() => {
        timer = undefined;
        void (async () => {
          try {
            const params = new URLSearchParams({ q: query, limit: '8' });
            const response = await send(`${API_BASE}/search?${params}`, {
              signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' },
            });
            if (!owns()) return;
            if (!response.ok) throw new Error('Search failed');
            const body: unknown = await response.json();
            if (!owns()) return;
            publish({ ...parseSpotlight(body), loading: false, error: null });
          } catch {
            if (owns()) publish({ ...emptySpotlight(), error: 'No se pudo completar la búsqueda. Intenta de nuevo.' });
          }
        })();
      }, 250);
    },
    dispose() { invalidate(); disposed = true; },
  };
}

export const RECENT_SEARCHES_KEY = 'darkvoid_recent_searches';
type SearchStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function normalizeRecent(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item: unknown) => {
    if (typeof item !== 'string' || !validSearch(item)) return [];
    const query = item.trim();
    const key = query.toLocaleLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [query];
  }).slice(0, 5);
}
export function readRecent(storage: () => SearchStorage): string[] {
  try { return normalizeRecent(JSON.parse(storage().getItem(RECENT_SEARCHES_KEY) ?? '[]')); }
  catch { return []; }
}
export function rememberSearch(query: string, current: string[], storage: () => SearchStorage): string[] {
  const next = normalizeRecent([query, ...current]);
  try { storage().setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)); } catch { /* Session history still works. */ }
  return next;
}
export function clearRecent(storage: () => SearchStorage): void {
  try { storage().removeItem(RECENT_SEARCHES_KEY); } catch { /* Storage is optional. */ }
}
