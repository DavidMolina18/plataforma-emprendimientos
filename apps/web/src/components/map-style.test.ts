import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAP_STYLE } from './map-style';
import { MAP_STYLE as PICKER_STYLE } from './location-picker';

test('shared raster style has literal CARTO URLs, source zooms and linked attribution', () => {
  assert.equal(MAP_STYLE.version, 8);
  assert.equal(PICKER_STYLE, MAP_STYLE);
  assert.deepEqual(Object.keys(MAP_STYLE.sources), ['carto-dark']);
  const source = MAP_STYLE.sources['carto-dark'];
  assert.equal(source.type, 'raster');
  if (source.type !== 'raster') assert.fail('expected raster source');
  assert.deepEqual(source.tiles, [
    'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
    'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
    'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
  ]);
  assert.equal(source.tileSize, 256);
  assert.equal(source.minzoom, 0);
  assert.equal(source.maxzoom, 20);
  assert.match(source.attribution!, /href="https:\/\/www.openstreetmap.org\/copyright">OpenStreetMap/);
  assert.match(source.attribution!, /href="https:\/\/carto.com\/attributions">CARTO/);
  assert.equal(MAP_STYLE.glyphs, undefined);
  assert.equal(MAP_STYLE.sprite, undefined);
  assert.deepEqual(MAP_STYLE.layers, [{ id: 'carto-dark', type: 'raster', source: 'carto-dark' }]);
});

test('raster layer has no exclusive maxzoom cutoff at source zoom 20 or higher', () => {
  const layer = MAP_STYLE.layers[0];
  assert.equal(layer.maxzoom, undefined);
  // Layer visibility uses an exclusive maxzoom; source maxzoom only caps requested tiles.
  for (const zoom of [0, 19.99, 20, 22]) {
    assert.equal(zoom >= (layer.minzoom ?? 0) && zoom < (layer.maxzoom ?? 24), true);
  }
});

test('both production consumers use the shared style and preserve visible attribution', () => {
  const explorer = readFileSync(new URL('./map-explorer-map.ts', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('./LocationPicker.tsx', import.meta.url), 'utf8');
  assert.match(explorer, /import \{ MAP_STYLE \} from '\.\/map-style'/);
  assert.match(explorer, /style: MAP_STYLE/);
  assert.match(explorer, /new library.AttributionControl\(\{ compact: false \}\)/);
  assert.match(picker, /MAP_STYLE.*from '\.\/location-picker'/);
  assert.match(picker, /style: MAP_STYLE.*attributionControl: \{\}/);
  for (const source of [explorer, picker]) {
    assert.doesNotMatch(source, /https:\/\/.*style\.json|discovery-count|point_count_abbreviated/);
  }
});
