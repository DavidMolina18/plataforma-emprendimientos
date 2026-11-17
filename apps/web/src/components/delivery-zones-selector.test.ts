import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DELIVERY_PRESETS, normalizeZones, toggleZone } from './delivery-zones';

test('presets and custom additions preserve unknown preloaded zones, trim and deduplicate', () => {
  assert.deepEqual(DELIVERY_PRESETS, ['Medellín', 'Envigado', 'Itagüí', 'Bello', 'Sabaneta', 'La Estrella', 'Rionegro', 'Envíos Nacionales']);
  assert.deepEqual(normalizeZones([' Custom ', '', 'Custom', '  ', 'Bello']), ['Custom', 'Bello']);
  assert.deepEqual(toggleZone(['Custom'], ' Medellín '), ['Custom', 'Medellín']);
  assert.deepEqual(toggleZone(['Custom', 'Medellín'], 'Medellín'), ['Custom']);
  assert.deepEqual(toggleZone(['Custom'], ''), ['Custom']);
  const original = ['Custom'];
  toggleZone(original, 'Bello');
  assert.deepEqual(original, ['Custom']);
});
