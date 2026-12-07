import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { trackWhatsappClick, API_BASE } from '../lib/api';
import { WhatsAppButton } from './WhatsAppButton';
import { ProductGallery } from './ProductGallery';
import { galleryDescription, galleryIndex, galleryMotion, orderedGallery } from './product-gallery';

const images = [
  { id: 'b', image_url: 'https://example.test/b.png', caption: null, display_order: 2 },
  { id: 'c', image_url: 'https://example.test/c.png', caption: 'Taza artesanal', display_order: 0 },
  { id: 'a', image_url: 'https://example.test/a.png', caption: '', display_order: 2 },
];

test('compatibility helper dispatches new telemetry once and returns before delivery', async () => {
  let resolve!: (value: Response) => void;
  const pending = new Promise<Response>((done) => { resolve = done; });
  const calls: unknown[][] = [];
  const result = trackWhatsappClick('business/id', ((...args: unknown[]) => { calls.push(args); return pending; }) as typeof fetch);
  assert.equal(result, undefined);
  assert.deepEqual(calls, [[`${API_BASE}/telemetry`, {
    method: 'POST', keepalive: true, credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ businessId: 'business/id', eventType: 'whatsapp_click', source: 'web', metadata: {} }),
  }]]);
  resolve(new Response(null, { status: 500 }));
  await pending;
});

test('synchronous exceptions and rejected tracking promises do not escape or block navigation', async () => {
  assert.doesNotThrow(() => trackWhatsappClick('id', (() => { throw new Error('transport'); }) as typeof fetch));
  assert.equal(trackWhatsappClick('id', (() => Promise.reject(new Error('offline'))) as typeof fetch), undefined);
  await new Promise<void>((resolve) => setImmediate(resolve));
});

test('WhatsApp anchor retains safe original destination and all three profile activations are wired once', () => {
  const html = renderToStaticMarkup(createElement(WhatsAppButton, { whatsapp: '+57 (300) 123-4567', businessName: 'Marca', businessId: 'id' }));
  assert.match(html, /href="https:\/\/wa.me\/573001234567\?text=/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  const button = readFileSync(join(process.cwd(), '../web/src/components/WhatsAppButton.tsx'), 'utf8');
  assert.equal((button.match(/eventType: 'whatsapp_click'/g) ?? []).length, 1);
  assert.doesNotMatch(button, /preventDefault|onPointer|onKeyDown|await track/);
  const page = readFileSync(join(process.cwd(), '../web/src/app/emprendimientos/[slug]/page.tsx'), 'utf8');
  assert.equal((page.match(/<WhatsAppButton\b[^>]*\bbusinessId=\{business.id\}/g) ?? []).length, 3);
  assert.doesNotMatch(page, /['"]use client['"]/);
  assert.match(page, /<ProductGallery key=\{business.id\}/);
});

test('gallery ordering is deterministic without mutating input; captions and navigation have safe boundaries', () => {
  assert.deepEqual(orderedGallery(images).map((image) => image.id), ['c', 'a', 'b']);
  assert.deepEqual(images.map((image) => image.id), ['b', 'c', 'a']);
  assert.deepEqual(orderedGallery(), []);
  assert.equal(galleryDescription(images[0], 'Marca', 1), 'Producto 2 de Marca');
  assert.equal(galleryDescription(images[1], 'Marca', 0), 'Taza artesanal');
  assert.equal(galleryIndex(0, -1, 3), 0);
  assert.equal(galleryIndex(2, 1, 3), 2);
  assert.equal(galleryIndex(0, 1, 3), 1);
  assert.equal(galleryIndex(0, 1, 0), 0);
});

test('gallery empty state is absent; static rail and native dialog expose accessible controls and descriptions', () => {
  assert.equal(renderToStaticMarkup(createElement(ProductGallery, { businessName: 'Marca' })), '');
  const html = renderToStaticMarkup(createElement(ProductGallery, { images, businessName: 'Marca' }));
  assert.ok(html.indexOf('c.png') < html.indexOf('a.png'));
  assert.match(html, /aria-haspopup="dialog"/);
  assert.match(html, /alt="Taza artesanal"/);
  assert.match(html, /<dialog[^>]+aria-label="Galería de productos de Marca"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /Cerrar galería/);
  assert.doesNotMatch(html, /<dialog[^>]+\bopen=/);
});

test('reduced motion removes scale/travel/duration; dialog delegates modality/Escape and restores trigger focus', () => {
  assert.deepEqual(galleryMotion(true), { initial: { opacity: 1, scale: 1 }, animate: { opacity: 1, scale: 1 }, transition: { duration: 0 } });
  assert.equal(galleryMotion(false).transition.duration, 0.2);
  // Wiring only: native top-layer, focus trap, image errors and keyboard events
  // still need a real mounted/browser harness, not static rendering.
  const source = readFileSync(join(process.cwd(), '../web/src/components/ProductGallery.tsx'), 'utf8');
  assert.match(source, /showModal\(\)/);
  assert.match(source, /trigger.current.focus\(\)/);
  assert.match(source, /useReducedMotion\(\)/);
  assert.match(source, /onError=\{\(\) => setFailedUrl/);
  assert.doesNotMatch(source, /onCancel=|key === 'Escape'/);
});
