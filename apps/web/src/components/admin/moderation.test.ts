import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchAdminBusinesses, updateBusinessStatus } from '../../lib/api';
import type { AdminBusiness } from '../../types/business';
import { displayDate, displayModality, mergeModeratedBusiness, RequestRevision, safeImageUrl } from './moderation';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const business: AdminBusiness = {
  id: 'business', name: 'Example', slug: 'example', tagline: 'Example tagline',
  story: 'Full story', whatsapp: '123456789', category_id: 'category',
  logo_image: null, cover_image: null, views_count: null, status: 'PENDING',
  created_at: null, updated_at: null, owner_id: 'owner',
  category: { id: 'category', name: 'Category', slug: 'category' },
  owner: { name: 'Owner', email: 'owner@example.test' },
};

test('admin listing uses explicit status, private token, no-store, and AbortSignal', async () => {
  const controller = new AbortController();
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/businesses\?status=PENDING$/);
    assert.equal(init?.cache, 'no-store');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer isolated-token');
    assert.equal(init?.signal, controller.signal);
    return Response.json({ success: true, data: [business] });
  };
  assert.deepEqual(await fetchAdminBusinesses('PENDING', 'isolated-token', controller.signal), [business]);
});

test('PATCH sends only the decision and preserves joins when reconciling the returned row', async () => {
  const { owner: _owner, category: _category, ...row } = business;
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /\/businesses\/business\/status$/);
    assert.equal(init?.method, 'PATCH');
    assert.equal(init?.body, JSON.stringify({ status: 'APPROVED' }));
    assert.equal(init?.cache, 'no-store');
    return Response.json({ success: true, data: { ...row, status: 'APPROVED' } });
  };
  const updated = mergeModeratedBusiness(business, await updateBusinessStatus('business', 'APPROVED', 'token'));
  assert.equal(updated.status, 'APPROVED');
  assert.deepEqual(updated.owner, business.owner);
  assert.deepEqual(updated.category, business.category);
});

test('helpers reject API error envelopes, malformed data, and missing tokens', async () => {
  globalThis.fetch = async () => Response.json({ success: false, error: 'Access denied' }, { status: 403 });
  await assert.rejects(fetchAdminBusinesses('APPROVED', 'token'), /Access denied/);
  globalThis.fetch = async () => Response.json({ success: false, error: 'Decision failed' });
  await assert.rejects(updateBusinessStatus('business', 'REJECTED', 'token'), /Decision failed/);
  globalThis.fetch = async () => Response.json({ success: true, data: [{ id: 'incomplete' }] });
  await assert.rejects(fetchAdminBusinesses('PENDING', 'token'), /datos de moderación no válidos/);
  globalThis.fetch = async () => { throw new Error('must not fetch without token'); };
  await assert.rejects(fetchAdminBusinesses('PENDING', ''), /sesión/);
});

test('abort is propagated instead of being swallowed as an empty successful list', async () => {
  globalThis.fetch = async (_url, init) => {
    assert.equal(init?.signal?.aborted, true);
    throw new DOMException('Aborted', 'AbortError');
  };
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(fetchAdminBusinesses('PENDING', 'token', controller.signal), { name: 'AbortError' });
});

test('unknown modality, invalid dates, and unsafe links do not fabricate metadata', () => {
  assert.equal(displayModality(null), 'Modalidad no especificada');
  assert.equal(displayModality('   '), 'Modalidad no especificada');
  assert.match(displayModality('Atención DIGITAL'), /^Digital \(según la dirección\)$/);
  assert.match(displayModality('Street 123'), /^Presencial \(según la dirección\)$/);
  assert.equal(displayDate(null), 'Fecha no disponible');
  assert.equal(displayDate('invalid'), 'Fecha no disponible');
  assert.equal(safeImageUrl('javascript:alert(1)'), undefined);
  assert.equal(safeImageUrl('data:text/html,x'), undefined);
  assert.equal(safeImageUrl('https://example.test/image.png'), 'https://example.test/image.png');
});

test('invalidated reads cannot publish after tab, mutation, or auth cleanup', async () => {
  const revision = new RequestRevision();
  const oldRead = revision.invalidate();
  const publish = Promise.resolve().then(() => revision.isCurrent(oldRead));
  const newRead = revision.invalidate();
  assert.equal(await publish, false);
  assert.equal(revision.isCurrent(newRead), true);
  revision.invalidate();
  assert.equal(revision.isCurrent(newRead), false);
});
