import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { BusinessAnalytics, BusinessGalleryImage } from '../types/business';
import { API_BASE, deleteGalleryImage, fetchBusinessAnalytics, fetchMyBusiness, OwnerApiError, uploadGalleryImage } from '../lib/api';
import { AnalyticsMetrics, BusinessInsights, GalleryDeleteButton, GalleryUploadFields, HistoricalMetricsWarning } from './BusinessInsights';
import { clickViewRatio, OwnerGallerySession, validateGalleryUpload } from './owner-gallery';

const id = 'a1234567-1234-4234-8234-123456789abc';
const image: BusinessGalleryImage = { id, image_url: 'https://images.example/product.png', caption: 'Producto', display_order: 0 };
const data = (gallery: BusinessGalleryImage[] = []): BusinessAnalytics => ({ views_count: 10, total_whatsapp_clicks: 2, gallery });
const file = () => new File(['image bytes'], 'product.png', { type: 'image/png' });
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fixture() {
  let server = data();
  let readError: Error | undefined;
  let removeError: Error | undefined;
  let uploadError: Error | undefined;
  let own = true;
  const calls: string[] = [];
  const api = {
    async read(_signal: AbortSignal): Promise<BusinessAnalytics | null> { calls.push('read'); if (readError) throw readError; return server; },
    async upload(_file: File, _caption: string, _signal: AbortSignal) {
      calls.push('upload'); if (uploadError) throw uploadError; server = data([image]); return image;
    },
    async remove(_id: string, _signal: AbortSignal) { calls.push('remove'); if (removeError) throw removeError; server = data(); },
    async stillOwnsBusiness(_signal: AbortSignal) { calls.push('owns'); return own; },
  };
  const session = new OwnerGallerySession(api);
  return { api, session, calls, setServer: (value: BusinessAnalytics) => { server = value; },
    failRead: (value?: Error) => { readError = value; }, failRemove: (value?: Error) => { removeError = value; },
    failUpload: (value?: Error) => { uploadError = value; }, setOwn: (value: boolean) => { own = value; } };
}

test('metrics preserve zero/unknown denominators and report raw ratios above 100% honestly', () => {
  assert.equal(clickViewRatio(null), '—');
  assert.equal(clickViewRatio({ ...data(), views_count: 0 }), '—');
  assert.equal(clickViewRatio({ ...data(), views_count: 2, total_whatsapp_clicks: 5 }), '250 %');
  const html = renderToStaticMarkup(createElement(AnalyticsMetrics, { data: { ...data(), views_count: 0 }, fallbackViews: 19 }));
  assert.match(html, /Sin vistas no se puede calcular/);
  assert.match(html, /Eventos totales, no personas únicas/);
  assert.doesNotMatch(html, /NaN|Infinity|>19</);
  const pending = renderToStaticMarkup(createElement(AnalyticsMetrics, { data: null, fallbackViews: 19 }));
  assert.match(pending, />19</);
  assert.equal((pending.match(/>—</g) ?? []).length, 2);
});

test('client upload guidance validates MIME, size, caption and capacity without pretending to sniff content', () => {
  assert.equal(validateGalleryUpload(file(), '', 4), null);
  for (const [value, caption, count] of [
    [null, '', 0], [file(), '', 5], [file(), 'x'.repeat(201), 0],
    [new File(['svg'], 'x.svg', { type: 'image/svg+xml' }), '', 0],
    [new File([], 'x.png', { type: 'image/png' }), '', 0],
    [new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'x.png', { type: 'image/png' }), '', 0],
  ] as const) assert.equal(typeof validateGalleryUpload(value, caption, count), 'string');
});

test('unavailable historical metrics remain unknown and show a nonblocking warning outside legacy cards', () => {
  const partial = { gallery: [image] };
  assert.equal(clickViewRatio(partial), '—');
  assert.equal(clickViewRatio({ ...partial, views_count: 10 }), '—');
  const html = renderToStaticMarkup(createElement(AnalyticsMetrics, { data: partial, fallbackViews: 19 }));
  assert.equal((html.match(/>—</g) ?? []).length, 3);
  assert.doesNotMatch(html, />0<|>19<|NaN|Infinity/);
  assert.match(renderToStaticMarkup(createElement(HistoricalMetricsWarning, { data: partial })), /role="status".*métricas históricas/);
  const source = readFileSync(join(__dirname, 'BusinessInsights.tsx'), 'utf8');
  assert.match(source, /showLegacyMetrics && <AnalyticsMetrics[^]*?\/>}\s*<HistoricalMetricsWarning data={state.data}/);
});

test('owner API helpers authenticate/no-store, parse errors, and let FormData supply its own boundary', async () => {
  const original = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  let payload: unknown = data();
  let status = 200;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init: init! });
    return new Response(JSON.stringify({ success: status < 400, data: payload, error: 'internal details' }), { status });
  };
  try {
    const controller = new AbortController();
    assert.deepEqual(await fetchBusinessAnalytics('token', controller.signal), data());
    assert.equal(calls[0].url, `${API_BASE}/businesses/me/analytics`);
    assert.equal(calls[0].init.cache, 'no-store');
    assert.equal(calls[0].init.signal, controller.signal);
    assert.deepEqual(calls[0].init.headers, { Accept: 'application/json', Authorization: 'Bearer token' });
    payload = image;
    await uploadGalleryImage('business/id', file(), '  Taza  ', 'token');
    assert.match(calls[1].url, /business%2Fid\/gallery$/);
    const body = calls[1].init.body as FormData;
    assert.deepEqual([...body.keys()], ['image', 'caption']);
    assert.equal(body.get('caption'), 'Taza');
    assert.equal((calls[1].init.headers as Record<string, string>)['Content-Type'], undefined);
    payload = { id };
    await deleteGalleryImage('business', id, 'token');
    assert.equal(calls[2].init.method, 'DELETE');
    assert.equal(calls[2].init.cache, 'no-store');
    const count = calls.length;
    await assert.rejects(fetchBusinessAnalytics(''), (error) => error instanceof OwnerApiError && error.status === 401);
    assert.equal(calls.length, count);
    for (const code of [401, 403, 404, 409, 413, 500]) {
      status = code;
      await assert.rejects(fetchBusinessAnalytics('token'), (error) => error instanceof OwnerApiError && error.status === code && !error.message.includes('internal details'));
    }
    status = 200;
    payload = { gallery: [image] };
    assert.deepEqual(await fetchBusinessAnalytics('token'), payload);
    for (const gallery of [null, undefined, {}, [{ ...image, image_url: 'invalid' }]]) {
      payload = { gallery };
      await assert.rejects(fetchBusinessAnalytics('token'), /datos no válidos/);
    }
    payload = { ...data(), total_whatsapp_clicks: 'wrong' };
    await assert.rejects(fetchBusinessAnalytics('token'), /datos no válidos/);
    payload = null;
    assert.equal(await fetchBusinessAnalytics('token'), null);
    assert.equal(await fetchMyBusiness('token'), null);
  } finally { globalThis.fetch = original; }
});

test('initial load/error/empty analytics do not fabricate zeros; a failed refresh preserves accepted data', async () => {
  const f = fixture();
  assert.equal(f.session.getSnapshot().data, null);
  f.failRead(new Error('offline'));
  await f.session.start();
  assert.equal(f.session.getSnapshot().data, null);
  assert.equal(f.session.getSnapshot().needsRefresh, true);
  assert.ok(f.session.getSnapshot().readError);
  assert.equal(await f.session.upload(file(), ''), false);
  f.failRead();
  await f.session.refresh();
  assert.deepEqual(f.session.getSnapshot().data, data());
  f.failRead(new Error('offline'));
  await f.session.refresh();
  assert.deepEqual(f.session.getSnapshot().data, data());
  f.failRead(new OwnerApiError(401, 'La sesión venció.'));
  await f.session.refresh();
  assert.equal(f.session.getSnapshot().data, null);
  assert.match(f.session.getSnapshot().readError!, /sesión venció/);
});

test('successful authoritative recovery enables actual upload markup, selection and one upload; capacity stays locked', async () => {
  const f = fixture();
  let selected: File | null = null;
  const markup = () => renderToStaticMarkup(createElement(GalleryUploadFields, {
    state: f.session.getSnapshot(), file: selected, caption: '',
    onFileChange: (value) => { selected = value; }, onCaptionChange: () => {},
  }));
  assert.match(markup(), /<fieldset disabled=""/);
  f.failRead(new OwnerApiError(500, 'Read unavailable'));
  await f.session.start();
  assert.match(markup(), /<fieldset disabled=""/);
  assert.equal(await f.session.upload(file(), ''), false);
  f.failRead();
  await f.session.refresh();
  assert.equal(f.session.getSnapshot().readError, null);
  assert.equal(f.session.getSnapshot().needsRefresh, false);
  assert.doesNotMatch(markup(), /<fieldset disabled=""/);
  assert.match(markup(), /<button type="submit" disabled=""/);
  const fields = GalleryUploadFields({
    state: f.session.getSnapshot(), file: selected, caption: '',
    onFileChange: (value) => { selected = value; }, onCaptionChange: () => {},
  });
  const picker = fields.props.children[0].props.children[1];
  picker.props.onChange({ currentTarget: { files: [file()] } });
  assert.doesNotMatch(markup(), /<button type="submit" disabled=""/);
  assert.equal(await f.session.upload(selected, ''), true);
  assert.equal(f.calls.filter((call) => call === 'upload').length, 1);
  f.setServer(data(Array.from({ length: 5 }, (_, index) => ({ ...image, id: `${index}`, display_order: index }))));
  await f.session.refresh();
  assert.match(markup(), /<fieldset disabled=""/);
  assert.equal(await f.session.upload(selected, ''), false);
  f.session.dispose();
});

test('newest read wins even if an aborted transport returns late', async () => {
  const f = fixture();
  const first = deferred<BusinessAnalytics>();
  const second = deferred<BusinessAnalytics>();
  let call = 0;
  let oldSignal: AbortSignal | undefined;
  f.api.read = (signal) => { if (call++ === 0) { oldSignal = signal; return first.promise; } return second.promise; };
  const start = f.session.start();
  const refresh = f.session.refresh();
  assert.equal(oldSignal?.aborted, true);
  second.resolve({ ...data(), total_whatsapp_clicks: 9 });
  await refresh;
  first.resolve({ ...data(), total_whatsapp_clicks: 1 });
  await start;
  assert.equal(f.session.getSnapshot().data?.total_whatsapp_clicks, 9);
});

test('authoritative recovery with unavailable history enables selection, upload and deletion with fresh re-reads', async () => {
  const f = fixture();
  let gallery: BusinessGalleryImage[] = [];
  let unavailable = true;
  f.api.read = async () => {
    f.calls.push('read');
    if (unavailable) throw new OwnerApiError(500, 'Gallery unavailable');
    return { gallery };
  };
  f.api.upload = async () => { f.calls.push('upload'); gallery = [image]; return image; };
  f.api.remove = async () => { f.calls.push('remove'); gallery = []; };
  await f.session.start();
  assert.equal(await f.session.upload(file(), ''), false);
  unavailable = false;
  await f.session.refresh();
  let selected: File | null = null;
  const props = () => ({ state: f.session.getSnapshot(), file: selected, caption: '',
    onFileChange: (value: File | null) => { selected = value; }, onCaptionChange() {} });
  assert.doesNotMatch(renderToStaticMarkup(createElement(GalleryUploadFields, props())), /<fieldset disabled/);
  GalleryUploadFields(props()).props.children[0].props.children[1].props.onChange({ currentTarget: { files: [file()] } });
  assert.equal(await f.session.upload(selected, ''), true);
  assert.deepEqual(f.session.getSnapshot().data, { gallery: [image] });
  let deletion: Promise<boolean> | undefined;
  const button = GalleryDeleteButton({ image, description: 'Producto', retry: false, disabled: false,
    onRemove: (entry) => { deletion = f.session.remove(entry); return deletion; } });
  assert.equal(button.props.disabled, false);
  button.props.onClick();
  assert.equal(await deletion, true);
  assert.deepEqual(f.session.getSnapshot().data, { gallery: [] });
  assert.deepEqual(f.calls, ['read', 'read', 'upload', 'read', 'remove', 'read']);
  unavailable = true;
  await f.session.refresh();
  assert.equal(await f.session.remove(image), false);
  assert.equal(await f.session.upload(selected, ''), false);
  f.session.dispose();
});

test('no active business or denied ownership clears analytics and retained deletion metadata', async () => {
  for (const outcome of ['empty', 'denied']) {
    const f = fixture();
    f.setServer(data([image]));
    await f.session.start();
    f.failRemove(new Error('cleanup failed'));
    await f.session.remove(image);
    assert.equal(f.session.getSnapshot().failedDeletes.length, 1);
    f.api.read = async () => {
      if (outcome === 'denied') throw new OwnerApiError(403, 'No tienes permiso.');
      return null;
    };
    await f.session.refresh();
    assert.equal(f.session.getSnapshot().data, null);
    assert.deepEqual(f.session.getSnapshot().failedDeletes, []);
    assert.equal(await f.session.upload(file(), ''), false);
  }
});

test('synchronous mutation lock blocks duplicate/overlapping writes and refreshes authoritative data', async () => {
  const f = fixture();
  await f.session.start();
  const pending = deferred<BusinessGalleryImage>();
  let uploads = 0;
  f.api.upload = () => { uploads += 1; return pending.promise; };
  const first = f.session.upload(file(), 'Product');
  assert.equal(f.session.getSnapshot().busy, true);
  assert.equal(await f.session.upload(file(), 'Product'), false);
  assert.equal(await f.session.remove(image), false);
  await f.session.refresh();
  assert.equal(f.calls.filter((call) => call === 'read').length, 1);
  f.setServer(data([image]));
  pending.resolve(image);
  assert.equal(await first, true);
  assert.equal(uploads, 1);
  assert.deepEqual(f.session.getSnapshot().data?.gallery, [image]);
  assert.equal(f.session.getSnapshot().busy, false);
  assert.equal(f.calls.filter((call) => call === 'read').length, 2);
});

test('confirmed mutation success is distinct from failed analytics refresh; writes wait for recovery', async () => {
  const f = fixture();
  await f.session.start();
  f.failRead(new Error('read unavailable'));
  assert.equal(await f.session.upload(file(), ''), true);
  assert.match(f.session.getSnapshot().notice!, /guardada/);
  assert.equal(f.session.getSnapshot().mutationError, null);
  assert.ok(f.session.getSnapshot().readError);
  assert.deepEqual(f.session.getSnapshot().data?.gallery, [image]);
  assert.equal(await f.session.upload(file(), ''), false);
  f.failRead();
  await f.session.refresh();
  assert.equal(f.session.getSnapshot().needsRefresh, false);
});

test('server overflow and ambiguous upload errors remain explicit and trigger refresh instead of blind retry', async () => {
  const f = fixture();
  await f.session.start();
  f.failUpload(new OwnerApiError(409, 'Límite o limpieza pendiente.'));
  assert.equal(await f.session.upload(file(), ''), false);
  assert.match(f.session.getSnapshot().mutationError!, /Límite/);
  f.failUpload(new Error('transport'));
  assert.equal(await f.session.upload(file(), ''), false);
  assert.match(f.session.getSnapshot().mutationError!, /confirmar/);
  assert.equal(f.calls.filter((call) => call === 'read').length, 3);
});

test('failed deletion ID survives refreshed tombstone omission and can be retried', async () => {
  const f = fixture();
  f.setServer(data([image]));
  await f.session.start();
  f.failRemove(new OwnerApiError(500, 'Limpieza pendiente.'));
  f.setServer(data()); // Simulate hidden tombstone after partial server failure.
  assert.equal(await f.session.remove(image), false);
  assert.deepEqual(f.session.getSnapshot().data?.gallery, []);
  assert.deepEqual(f.session.getSnapshot().failedDeletes, [image]);
  f.failRemove();
  assert.equal(await f.session.remove(image), true);
  assert.deepEqual(f.session.getSnapshot().failedDeletes, []);
});

test('404 is not silently successful; only a known retry with confirmed current ownership can finish', async () => {
  const f = fixture();
  await f.session.start();
  f.failRemove(new OwnerApiError(404, 'No disponible.'));
  assert.equal(await f.session.remove(image), false);
  assert.equal(f.calls.includes('owns'), false);
  f.setOwn(false);
  assert.equal(await f.session.remove(image), false);
  assert.equal(f.session.getSnapshot().failedDeletes.length, 1);
  f.setOwn(true);
  assert.equal(await f.session.remove(image), true);
  assert.equal(f.session.getSnapshot().failedDeletes.length, 0);
});

test('dispose cancels read/write and prevents all late updates; re-setup cannot be overwritten by old work', async () => {
  const f = fixture();
  await f.session.start();
  const pending = deferred<BusinessGalleryImage>();
  let oldSignal: AbortSignal | undefined;
  f.api.upload = (_file, _caption, signal) => { oldSignal = signal; return pending.promise; };
  const oldWrite = f.session.upload(file(), '');
  f.session.dispose();
  assert.equal(oldSignal?.aborted, true);
  await f.session.start();
  const snapshot = f.session.getSnapshot();
  pending.resolve(image);
  assert.equal(await oldWrite, false);
  assert.equal(f.session.getSnapshot(), snapshot);
  assert.equal(snapshot.busy, false);
  const lateRead = deferred<BusinessAnalytics>();
  f.api.read = () => lateRead.promise;
  const read = f.session.refresh();
  f.session.dispose();
  const disposed = f.session.getSnapshot();
  lateRead.resolve(data([image]));
  await read;
  assert.equal(f.session.getSnapshot(), disposed);
});

test('manager initial markup disables mutations until authoritative load; dashboard keys exclude credentials', () => {
  const business = { id: 'business', name: 'Marca', views_count: 7 } as any;
  const html = renderToStaticMarkup(createElement(BusinessInsights, { business, token: 'token' }));
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /<fieldset disabled=""/);
  assert.match(html, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(html, /maxLength="200"/i);
  assert.doesNotMatch(html, /\bmultiple=/);
  const source = readFileSync(join(process.cwd(), '../web/src/app/dashboard/page.tsx'), 'utf8');
  assert.match(source, /<DashboardSession key=\{JSON.stringify\(\[user\?\.id, isAuthenticated, isLoading\]\)\}/);
  assert.ok(source.includes('<BusinessInsights key={`insights-${business.id}`}'));
  assert.match(source, /businessToken !== token/);
  assert.match(source, /version === businessRequest.current/);
  assert.match(source, /businessAbort.current\?\.abort\(\)/);
  // Source/static evidence is not mounted auth-switch, file-picker or a11y proof.
});
