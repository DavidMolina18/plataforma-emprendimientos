import React from 'react';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { DropBadge, DropIndicator } from './DropBadge';
import { OwnerDrops } from './OwnerDrops';
import type { Business } from '../types/business';

const drop = { id: 'd', title: '<Oferta>', description: '<script>no</script>', expires_at: '2026-12-01T12:00:00Z' };
const now = Date.parse('2026-12-01T10:30:00Z');
test('banner and map countdown render safe Spanish text; expired/legacy metadata is hidden', () => {
  const markup = renderToStaticMarkup(<DropIndicator business={{ active_drop: drop }} now={now} variant="banner" />);
  assert.match(markup, /DROP ACTIVO/);
  assert.match(markup, /Tiempo restante: 1h 30m/);
  assert.match(markup, /&lt;Oferta&gt;/);
  assert.doesNotMatch(markup, /<script>/);
  assert.match(renderToStaticMarkup(<DropIndicator business={{ active_drop: drop }} now={now} variant="map" />), /Termina en/);
  assert.equal(renderToStaticMarkup(<DropIndicator business={{ active_drop: drop }} now={Date.parse(drop.expires_at)} />), '');
  assert.equal(renderToStaticMarkup(<DropIndicator business={{ has_active_drop: true }} now={now} />), '');
});
test('server markup defers clock-dependent indicators until mount', () => {
  assert.equal(renderToStaticMarkup(<DropBadge business={{ active_drop: drop }} />), '');
});
test('owner markup labels controls and discloses unapproved feed limits without exposing the token', () => {
  const markup = renderToStaticMarkup(<OwnerDrops business={{ id: 'b', status: 'PENDING' } as Business} token="private-session-token" />);
  assert.match(markup, /Lanzar Drop Efímero/);
  assert.match(markup, /estado previo no está disponible/);
  assert.match(markup, /maxLength="90"/);
  assert.match(markup, /maxLength="240"/);
  assert.match(markup, /24 horas/);
  assert.match(markup, /48 horas/);
  assert.doesNotMatch(markup, /private-session-token|No tienes un Drop activo/);
});
