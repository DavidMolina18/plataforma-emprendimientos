import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BusinessCard, DecisionButtons } from './BusinessCard';
import { StatusTabs } from './StatusTabs';
import { ModerationDialog } from './ModerationDialog';
import { AdminWorkspace } from './AdminWorkspace';
import type { AdminBusiness } from '../../types/business';

const business: AdminBusiness = {
  id: 'business', name: 'Example', slug: 'example', tagline: 'Tagline', story: 'Complete story',
  whatsapp: '+123456789', category_id: 'category', logo_image: null, cover_image: null,
  views_count: 3, status: 'PENDING', created_at: '2026-11-08T12:00:00Z', updated_at: null,
  owner_id: 'owner', owner: { name: 'Owner', email: 'owner@example.test' },
  category: { id: 'category', name: 'Category', slug: 'category' },
};
const noop = () => {};

// Server rendering verifies rendered content/contracts, not mounted effects or browser interaction.
test('card renders 16:9 cover, requested styles, owner/category/date and honest unknown modality', () => {
  const html = renderToStaticMarkup(<BusinessCard business={business} pending={false} onDetails={noop} onDecision={noop} />);
  for (const expected of ['aspect-video', 'bg-carbon', 'border-slateVeil/40', 'text-tealPulse', 'text-deepInk', 'font-bold', 'border-red-500/50', 'text-red-400', 'hover:bg-red-500/10', 'Example', 'Tagline', 'Owner', 'owner@example.test', 'Category', '2026', 'Modalidad no especificada', 'Ver detalles']) {
    assert.ok(html.includes(expected), expected);
  }
});

test('status tabs render only three statuses and an active div indicator; pending decisions are disabled', () => {
  const tabs = renderToStaticMarkup(<StatusTabs status="PENDING" onChange={noop} />);
  assert.equal((tabs.match(/role="tab"/g) ?? []).length, 3);
  assert.equal((tabs.match(/aria-selected="true"/g) ?? []).length, 1);
  assert.match(tabs, /<div aria-hidden="true" class="absolute inset-0/);
  const buttons = renderToStaticMarkup(<DecisionButtons business={business} pending onDecision={noop} />);
  assert.equal((buttons.match(/disabled=""/g) ?? []).length, 2);
});

test('native dialog keeps complete details/contact and rejection confirmation separate', () => {
  const props = { business, pending: false, error: '', onClose: noop, onDecision: noop, onCancelReject: noop };
  const details = renderToStaticMarkup(<ModerationDialog {...props} mode="details" />);
  assert.match(details, /<dialog/);
  for (const text of ['Complete story', 'owner@example.test', 'Historia del emprendimiento', 'https://wa.me/123456789', 'noopener noreferrer', 'Cerrar']) assert.ok(details.includes(text), text);
  const reject = renderToStaticMarkup(<ModerationDialog {...props} mode="reject" />);
  assert.match(reject, /Confirmar rechazo/);
  assert.match(reject, /Cancelar/);
  assert.doesNotMatch(reject, /Complete story/);
});

test('initial workspace render announces loading, never an empty state or success', () => {
  const html = renderToStaticMarkup(<AdminWorkspace token="isolated-token" />);
  assert.match(html, /Cargando emprendimientos/);
  assert.match(html, /aria-live="polite"/);
  assert.doesNotMatch(html, /No hay emprendimientos|correctamente/);
});
