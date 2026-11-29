import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { catalogCategoryUrl, parseCategoryDirectory, resolveCatalogCategory } from './catalog-category';
import { createNearbyDiscovery } from './nearby-discovery';

const categories = [{ id: 'cat-1', name: 'Arte', slug: 'arte' }, { id: 'empty', name: 'Vacía', slug: 'sin negocios' }];

test('validated directory supports categories without initial businesses, skips malformed/duplicate rows', () => {
  assert.deepEqual(parseCategoryDirectory([null, {}, ...categories, categories[0]]), categories);
  assert.deepEqual(parseCategoryDirectory(null), []);
});

test('category query resolves slugs, not IDs; unknown/empty/duplicate values remain explicit', () => {
  assert.deepEqual(resolveCatalogCategory('', categories), { id: null, invalid: false });
  assert.deepEqual(resolveCatalogCategory('other=1', categories), { id: null, invalid: false });
  assert.deepEqual(resolveCatalogCategory('category=arte', categories), { id: 'cat-1', invalid: false });
  assert.deepEqual(resolveCatalogCategory('category=sin%20negocios', categories), { id: 'empty', invalid: false });
  for (const query of ['category=', 'category=+', 'category=unknown', 'category=cat-1', 'category=arte&category=arte', 'category=%E0%A4%A']) {
    assert.deepEqual(resolveCatalogCategory(query, categories), { id: null, invalid: true });
  }
});

test('chip URLs preserve unrelated parameters/hash and back-forward query snapshots resolve independently', () => {
  const initial = 'https://example.com/?other=keep#catalog';
  const next = catalogCategoryUrl(initial, 'sin negocios');
  assert.equal(next, '/?other=keep&category=sin+negocios#catalog');
  assert.equal(catalogCategoryUrl(`https://example.com${next}`, null), '/?other=keep#catalog');
  const snapshots = ['?category=arte', '?category=sin+negocios', '?category=arte', ''];
  assert.deepEqual(snapshots.map((query) => resolveCatalogCategory(query, categories).id), ['cat-1', 'empty', 'cat-1', null]);
});

test('actual nearby session preserves location/radius while URL-resolved category changes', () => {
  const requests: { categoryId: string | null; location: { lat: number; lng: number }; radiusKm: number | null }[] = [];
  const session = createNearbyDiscovery(() => {}, { categoryId: null, search: 'local text' }, async (filters) => {
    requests.push(filters);
    return [];
  });
  let locations = 0;
  session.locate({ getCurrentPosition(success) {
    locations++;
    success({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition);
  } });
  session.setRadius(5);
  for (const query of ['category=arte', 'category=sin+negocios', 'category=arte']) {
    session.setFilters({ categoryId: resolveCatalogCategory(query, categories).id, search: 'local text' });
  }
  assert.equal(locations, 1);
  assert.deepEqual(requests.at(-1)?.location, { lat: 1, lng: 2 });
  assert.equal(requests.at(-1)?.radiusKm, 5);
  assert.equal(requests.at(-1)?.categoryId, 'cat-1');
  session.dispose();
});

test('homepage/query wiring has Suspense and no catalog key or nearby reset on URL selection', () => {
  // Wiring, not browser history/navigation certification.
  const home = readFileSync('../web/src/app/page.tsx', 'utf8');
  const source = readFileSync('../web/src/components/CatalogExplorer.tsx', 'utf8');
  assert.match(home, /Promise\.all\(\[fetchApprovedBusinesses\(\), fetchCategories\(\)\]\)/);
  assert.match(home, /<Suspense/);
  assert.match(home, /categories=\{categories\}/);
  assert.doesNotMatch(home, /<CatalogExplorer key=/);
  assert.match(source, /useSearchParams\(\)\.toString\(\)/);
  assert.match(source, /window\.history\.pushState\(null, '', next\)/);
  // Public catalog data also drives the online rail while nearby spatial rows remain server-owned.
  assert.match(source, /void loadCategory\(selectedCategory\)/);
  assert.match(source, /catalogDiscoveryRows\(businesses, .*nearby\)/);
  assert.match(source, /La categoría no está disponible/);
  assert.doesNotMatch(source, /appliedCategory/);
  assert.match(source, /if \(invalidCategory\) \{/);
  assert.match(source, /cache: 'no-store'/);
  const select = source.slice(source.indexOf('const handleSelectCategory'), source.indexOf('// Filter businesses'));
  assert.doesNotMatch(select, /reset\(|setSearchQuery|setViewMode|locate\(/);
});
