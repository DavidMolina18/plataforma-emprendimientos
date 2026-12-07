import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BusinessQrKit } from '../components/BusinessQrKit';
import { composeQrCard, createQrKitController, encodeBusinessQr, QR_CTA, QR_OPTIONS, qrFilename,
  renderPrintableCard, trackedProfileUrl, type QrCard } from './business-qr';

const input = { origin: 'https://example.test', slug: 'café/one', name: 'Mi negocio', logo: '/logo.png' };
function canvasHost() {
  const calls: { method: string; args: unknown[]; color?: unknown }[] = [];
  const ctx = {
    fillStyle: '', font: '', textAlign: '', imageSmoothingEnabled: true,
    fillRect(...args: number[]) { calls.push({ method: 'fillRect', args, color: this.fillStyle }); },
    fillText(...args: unknown[]) { calls.push({ method: 'fillText', args, color: this.fillStyle }); },
    drawImage(...args: unknown[]) { calls.push({ method: 'drawImage', args }); },
    measureText(text: string) { return { width: text.length * 10 }; },
  };
  const canvas = { width: 0, height: 0, getContext: () => ctx, toDataURL: (type: string) => {
    calls.push({ method: 'toDataURL', args: [type] }); return 'data:image/png;base64,CARD';
  } } as unknown as HTMLCanvasElement;
  return { canvas, ctx, calls };
}
test('tracked target escapes only slug, keeps ref=qr, rejects unsafe origin and sanitizes filename', () => {
  assert.equal(trackedProfileUrl(input.origin, input.slug), 'https://example.test/emprendimientos/caf%C3%A9%2Fone?ref=qr');
  assert.throws(() => trackedProfileUrl('javascript:bad', 'one'));
  assert.equal(qrFilename('../bad/name'), 'qr----bad-name.png');
  assert.equal(QR_OPTIONS.margin, 4);
  assert.equal(QR_OPTIONS.color.light, '#ffffffff');
});
test('installed qrcode actually encodes tracked URL into a real608 PNG', async () => {
  const target = trackedProfileUrl(input.origin, input.slug);
  const image = await encodeBusinessQr(target);
  assert.match(image, /^data:image\/png;base64,/);
  const png = Buffer.from(image.split(',')[1], 'base64');
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 608);
  assert.equal(png.readUInt32BE(20), 608);
  assert.ok(png.length > 500);
});
test('entire1024 card composes dark background, identity, opaque quiet zone/QR, exact CTA and short URL', () => {
  const host = canvasHost();
  const qr = {} as CanvasImageSource;
  const logo = {} as CanvasImageSource;
  composeQrCard(host.canvas, input, trackedProfileUrl(input.origin, input.slug), qr, logo);
  assert.equal(host.canvas.width, 1024); assert.equal(host.canvas.height, 1024);
  assert.deepEqual(host.calls[0], { method: 'fillRect', args: [0, 0, 1024, 1024], color: '#040714' });
  assert.ok(host.calls.some((call) => call.method === 'fillRect' && call.color === '#ffffff'
    && JSON.stringify(call.args) === '[192,224,640,640]'));
  assert.ok(host.calls.some((call) => call.method === 'drawImage' && call.args[0] === qr
    && JSON.stringify(call.args.slice(1)) === '[208,240,608,608]'));
  assert.ok(host.calls.some((call) => call.method === 'drawImage' && call.args[0] === logo));
  assert.ok(host.calls.some((call) => call.method === 'fillText' && call.args[0] === input.name));
  assert.ok(host.calls.some((call) => call.method === 'fillText' && call.args[0] === QR_CTA));
  assert.ok(host.calls.some((call) => call.method === 'fillText' && call.args[0] === 'example.test/emprendimientos/café/one'));
  assert.equal(host.ctx.imageSmoothingEnabled, false);
});
test('real encoding enters production composition; optional logo failure/taint retries cleanly, required failures reject', async () => {
  const host = canvasHost();
  const targets: string[] = [];
  const loads: string[] = [];
  const card = await renderPrintableCard(input, {
    canvas: () => host.canvas,
    encode: async (target) => { targets.push(target); return encodeBusinessQr(target); },
    image: async (url) => { loads.push(url); if (url.endsWith('logo.png')) throw new Error('CORS'); return {} as CanvasImageSource; },
  });
  assert.equal(card.target, targets[0]);
  assert.equal(loads[1], 'https://example.test/logo.png');
  assert.match(loads[0], /^data:image\/png;base64,/);
  assert.equal(card.image, 'data:image/png;base64,CARD');
  assert.equal(host.calls.at(-1)?.method, 'toDataURL');
  let exports = 0;
  host.canvas.toDataURL = () => { if (++exports === 1) throw new Error('tainted'); return card.image; };
  await renderPrintableCard(input, { canvas: () => host.canvas, encode: encodeBusinessQr, image: async () => ({} as CanvasImageSource) });
  assert.equal(exports, 2);
  await assert.rejects(renderPrintableCard(input, {
    canvas: () => host.canvas, encode: async () => { throw new Error('encode'); }, image: async () => ({} as CanvasImageSource),
  }), /encode/);
  await assert.rejects(renderPrintableCard(input, {
    canvas: () => host.canvas, encode: encodeBusinessQr, image: async () => { throw new Error('QR load'); },
  }), /QR load/);
  host.canvas.toDataURL = () => 'data:,';
  await assert.rejects(renderPrintableCard({ ...input, logo: null }, {
    canvas: () => host.canvas, encode: encodeBusinessQr, image: async () => ({} as CanvasImageSource),
  }), /PNG export/);
});
test('unsafe logo schemes, embedded credentials and insecure remote images are never loaded', async () => {
  for (const logo of ['javascript:bad', 'data:image/png;base64,bad', 'https://user:secret@example.test/logo.png', 'http://remote.test/logo.png']) {
    const host = canvasHost();
    const images: string[] = [];
    await renderPrintableCard({ ...input, logo }, {
      canvas: () => host.canvas, encode: async () => 'data:image/png;base64,QR',
      image: async (url) => { images.push(url); return {} as CanvasImageSource; },
    });
    assert.deepEqual(images, ['data:image/png;base64,QR']);
  }
});
function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
test('controller guards generation/copy ownership, truthful denial and download errors, and supports replay', async () => {
  const builds: ReturnType<typeof pending<QrCard>>[] = [];
  const writes: string[] = [];
  let copy = pending<void>();
  const card = { target: trackedProfileUrl(input.origin, input.slug), image: 'data:image/png;base64,CARD', filename: 'qr.png' };
  const c = createQrKitController({
    build: () => { const task = pending<QrCard>(); builds.push(task); return task.promise; },
    write: (url) => { writes.push(url); return copy.promise; }, download: () => { throw new Error('blocked'); },
  });
  let notifications = 0;
  const unsubscribe = c.subscribe(() => { notifications++; });
  const first = c.start(); c.dispose(); const second = c.start();
  builds[0].resolve(card); await first; assert.equal(c.getSnapshot().card, null);
  builds[1].resolve(card); await second;
  const copying = c.copy();
  assert.equal(c.getSnapshot().notice, null);
  assert.equal(c.getSnapshot().busy, true);
  copy.reject(new Error('denied')); await copying;
  assert.match(c.getSnapshot().error!, /No se pudo copiar/);
  copy = pending<void>();
  const copied = c.copy(); copy.resolve(); await copied;
  assert.deepEqual(writes, [card.target, card.target]);
  assert.match(c.getSnapshot().notice!, /copiado/);
  c.download(); assert.match(c.getSnapshot().error!, /descarga/);
  copy = pending<void>();
  const stale = c.copy(); c.dispose();
  const before = notifications;
  copy.resolve(); await stale;
  assert.equal(notifications, before);
  const retry = c.start(); builds[2].reject(new Error('encode')); await retry;
  assert.equal(c.getSnapshot().card, null);
  assert.match(c.getSnapshot().error!, /generar/);
  unsubscribe();
});
test('SSR kit does not access window and labels complete printable card export, not bare QR', () => {
  const html = renderToStaticMarkup(React.createElement(BusinessQrKit, {
    business: { id: 'one', slug: input.slug, name: input.name, logo_image: null },
  }));
  assert.match(html, /1024 × 1024/);
  assert.match(html, /Escanea para ver novedades y ubicación/);
  assert.match(html, /Generando tarjeta QR/);
  assert.match(html, /disabled=""/);
});
