import { spotlightCategorySchema, type SpotlightCategory } from '../lib/spotlight-search';

export function parseCategoryDirectory(value: unknown): SpotlightCategory[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.flatMap((item) => {
    const row = spotlightCategorySchema.safeParse(item);
    if (!row.success || seen.has(row.data.id)) return [];
    seen.add(row.data.id);
    return [row.data];
  });
}

export function resolveCatalogCategory(query: string, categories: SpotlightCategory[]): { id: string | null; invalid: boolean } {
  const values = new URLSearchParams(query).getAll('category');
  if (!values.length) return { id: null, invalid: false };
  if (values.length !== 1 || !values[0]?.trim()) return { id: null, invalid: true };
  const category = categories.find((row) => row.slug === values[0]);
  return category ? { id: category.id, invalid: false } : { id: null, invalid: true };
}

export function catalogCategoryUrl(href: string, slug: string | null): string {
  const url = new URL(href);
  if (slug === null) url.searchParams.delete('category');
  else url.searchParams.set('category', slug);
  return `${url.pathname}${url.search}${url.hash}`;
}
