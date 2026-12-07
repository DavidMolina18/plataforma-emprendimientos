import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { DirectionsOptions } from './DirectionsMenu';
import { WhatsAppAnchor, WhatsAppButton } from './WhatsAppButton';
import { BusinessCard } from './BusinessCard';
import type { TelemetryEvent } from '../lib/telemetry';
import Link from 'next/link';
import { trackTelemetry } from '../lib/telemetry';

test('actual external directions anchors map exact providers, close once, never prevent navigation', () => {
  const events: TelemetryEvent[] = [];
  let closes = 0;
  const tree = DirectionsOptions({ id: 'menu', links: { google: 'https://google.test', waze: 'https://waze.test' },
    businessId: 'one', source: 'card', track: (event) => { events.push(event); }, close: () => { closes++; } });
  const anchors = tree.props.children as React.ReactElement<{
    href: string; target: string; rel: string; onClick(event: { stopPropagation(): void }): void;
  }>[];
  assert.equal(events.length, 0);
  for (const anchor of anchors) {
    assert.equal(anchor.props.target, '_blank');
    assert.equal(anchor.props.rel, 'noopener noreferrer');
    let stopped = false;
    anchor.props.onClick({ stopPropagation() { stopped = true; } });
    assert.equal(stopped, true);
  }
  assert.deepEqual(events.map((event) => event.metadata?.provider), ['google_maps', 'waze']);
  assert.ok(events.every((event) => event.source === 'card' && event.eventType === 'directions_click'));
  assert.equal(closes, 2);
});
test('real WhatsApp anchor preserves destination and isolates rejected telemetry transport', async () => {
  const events: TelemetryEvent[] = [];
  const anchor = WhatsAppAnchor({ businessId: 'one', businessName: 'Marca', whatsapp: '+573001234567',
    source: 'card', track: (event) => {
      events.push(event);
      trackTelemetry(event, { fetch: () => Promise.reject(new Error('offline')) });
    } });
  assert.match(anchor.props.href, /^https:\/\/wa.me\/573001234567\?text=/);
  assert.equal(anchor.props.rel, 'noopener noreferrer');
  assert.doesNotThrow(() => anchor.props.onClick());
  assert.deepEqual(events, [{ businessId: 'one', eventType: 'whatsapp_click', source: 'card' }]);
  await new Promise((resolve) => setImmediate(resolve));
});
test('card contact exists only for authentic optional phone and stays outside history Link', () => {
  const base = { id: 'one', name: 'One', slug: 'one', tagline: '', logo_image: null, cover_image: null };
  for (const [phone, expected] of [[undefined, 0], ['', 0], ['fake', 0], ['+573001234567', 1]] as const) {
    const tree = BusinessCard({ business: { ...base, whatsapp: phone } });
    let contacts = 0;
    function walk(node: React.ReactNode, nested = false) {
      if (!React.isValidElement<{ children?: React.ReactNode }>(node)) return;
      if (node.type === WhatsAppButton) { contacts++; assert.equal(nested, false); }
      React.Children.forEach(node.props.children, (child) => walk(child, nested || node.type === Link));
    }
    walk(tree);
    assert.equal(contacts, expected);
  }
});
