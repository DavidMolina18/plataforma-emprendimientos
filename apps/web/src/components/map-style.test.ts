import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MAP_STYLE } from './map-style';
import { MAP_STYLE as PICKER_STYLE } from './location-picker';

test('shared raster style has the official OSM URL, source zooms and linked attribution', () => {
  assert.equal(MAP_STYLE.version, 8);
  assert.equal(PICKER_STYLE, MAP_STYLE);
  assert.deepEqual(Object.keys(MAP_STYLE.sources), ['osm-tiles']);
  const source = MAP_STYLE.sources['osm-tiles'];
  assert.equal(source.type, 'raster');
  if (source.type !== 'raster') assert.fail('expected raster source');
  assert.deepEqual(source.tiles, [
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  ]);
  assert.equal(source.tileSize, 256);
  assert.equal(source.minzoom, 0);
  assert.equal(source.maxzoom, 19);
  assert.equal(source.attribution, '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors');
  assert.doesNotMatch(JSON.stringify(MAP_STYLE), /carto/i);
  assert.equal(MAP_STYLE.glyphs, undefined);
  assert.equal(MAP_STYLE.sprite, undefined);
  assert.deepEqual(MAP_STYLE.layers, [{ id: 'osm-dark-layer', type: 'raster', source: 'osm-tiles', paint: { 'raster-opacity': 1 } }]);
});

test('raster layer has no exclusive maxzoom cutoff at source zoom 19 or higher', () => {
  const layer = MAP_STYLE.layers[0];
  assert.equal(layer.maxzoom, undefined);
  // Layer visibility uses an exclusive maxzoom; source maxzoom only caps requested tiles.
  for (const zoom of [0, 18.99, 19, 19.99, 20, 22]) {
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
  assert.match(picker, /style: MAP_STYLE.*attributionControl: \{ compact: false \}/);
  for (const source of [explorer, picker]) {
    assert.doesNotMatch(source, /https:\/\/.*style\.json|discovery-count|point_count_abbreviated/);
  }
});

test('both sized native hosts opt into the exact canvas-only dark filter', () => {
  const explorer = readFileSync(new URL('./MapExplorer.tsx', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('./LocationPicker.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  assert.match(explorer, /<div ref=\{container\}[^>]*className="h-full w-full dark-void-map /);
  assert.match(picker, /<div ref=\{container\}[^>]*className="h-72 w-full dark-void-map /);
  for (const component of [explorer, picker]) {
    assert.equal(component.match(/dark-void-map/g)?.length, 1);
    assert.doesNotMatch(component, /filter\s*:/);
  }
  const rule = '.dark-void-map .maplibregl-canvas {\n  filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(95%) saturate(40%);\n}';
  assert.ok(css.replace(/\r\n/g, '\n').includes(rule));
  assert.equal(css.match(/dark-void-map/g)?.length, 1);
  assert.equal(css.match(/\bfilter\s*:/g)?.length, 1);
});
