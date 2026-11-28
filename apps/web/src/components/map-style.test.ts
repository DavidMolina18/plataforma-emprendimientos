import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAP_STYLE } from './map-style';
import { MAP_STYLE as PICKER_STYLE } from './location-picker';

test('both maps share the exact official OpenFreeMap dark style URL', () => {
  assert.equal(MAP_STYLE, 'https://tiles.openfreemap.org/styles/dark');
  assert.equal(PICKER_STYLE, MAP_STYLE);
});

test('both production consumers use the shared style and preserve visible attribution', () => {
  const explorer = readFileSync(new URL('./map-explorer-map.ts', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('./LocationPicker.tsx', import.meta.url), 'utf8');
  assert.match(explorer, /import \{ MAP_STYLE \} from '\.\/map-style'/);
  assert.match(explorer, /style: MAP_STYLE/);
  assert.match(explorer, /new library.AttributionControl\(\{ compact: false \}\)/);
  assert.match(picker, /MAP_STYLE.*from '\.\/location-picker'/);
  assert.match(picker, /style: MAP_STYLE.*attributionControl: \{ compact: false \}/);
  for (const source of [explorer, picker]) {
    assert.doesNotMatch(source, /https:\/\/.*style\.json|discovery-count|point_count_abbreviated/);
  }
});

test('both sized native hosts retain native colors without canvas inversion', () => {
  const explorer = readFileSync(new URL('./MapExplorer.tsx', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('./LocationPicker.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.match(explorer, /<div ref=\{container\}[^>]*className="h-full w-full /);
  assert.match(picker, /<div ref=\{container\}[^>]*className="h-72 w-full /);
  for (const component of [explorer, picker]) {
    assert.doesNotMatch(component, /dark-void-map/);
    assert.doesNotMatch(component, /filter\s*:/);
  }
  assert.doesNotMatch(css, /dark-void-map|\bfilter\s*:/);
  assert.match(explorer, /\[&_\.maplibregl-ctrl-icon\]:invert/);
});
