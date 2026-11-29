import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { fetchBusinessBySlug } from './api';
import BusinessDetailError from '../app/emprendimientos/[slug]/error';

const business = {
  id: 'one', name: 'One', slug: 'one', tagline: 'Local', story: 'Our story',
  whatsapp: '+573001234567', category_id: 'food', logo_image: null, cover_image: null,
  views_count: 1, status: 'APPROVED', created_at: null, updated_at: null,
  category: null, gallery: [],
};
const reply = (data: unknown, status = 200) => async () => new Response(JSON.stringify(data), { status });

test('detail preserves approved data, optional category and canonical images, and encodes the slug', async () => {
  const result = await fetchBusinessBySlug('café/one', async (input, init) => {
    assert.equal(new URL(String(input)).pathname, '/api/v1/businesses/caf%C3%A9%2Fone');
    assert.deepEqual(init?.headers, { Accept: 'application/json' });
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.next, undefined);
    return reply({ success: true, data: business })();
  });
  assert.equal(result?.slug, 'one');
  assert.equal(result?.category, null);
  assert.deepEqual(result?.gallery, []);
  assert.equal(result?.logo_image, null);
});

test('public detail retains nested drop fields and accepts legacy/null/invalid date metadata as inactive', async () => {
  const drop = { id: 'drop', title: 'Oferta', description: 'Hasta agotar existencias', expires_at: '2099-01-01T10:00:00-03:00' };
  const result = await fetchBusinessBySlug('one', reply({ success: true, data: { ...business, has_active_drop: true, active_drop: drop } }));
  assert.deepEqual(result?.active_drop, drop);
  for (const fields of [{}, { active_drop: null, has_active_drop: null },
    { active_drop: { ...drop, expires_at: 'invalid' } }, { active_drop: { ...drop, expires_at: null } }]) {
    assert.ok(await fetchBusinessBySlug('one', reply({ success: true, data: { ...business, ...fields } })));
  }
});

test('only HTTP 404 is genuine absence; operational statuses must not become not-found', async () => {
  assert.equal(await fetchBusinessBySlug('missing', reply({ success: false }, 404)), null);
  for (const status of [401, 403, 500, 503]) {
    await assert.rejects(fetchBusinessBySlug('one', reply({ success: false }, status)), new RegExp(String(status)));
  }
  await assert.rejects(fetchBusinessBySlug('one', async () => { throw new Error('offline'); }), /offline/);
});

test('successful approved details normalize optional gallery and accept nullable public fields', async () => {
  for (const gallery of [undefined, null, []]) {
    for (const fields of [{}, { address: null, instagram_url: null },
      { address: 'Main street', instagram_url: 'https://instagram.com/example' }]) {
      const result = await fetchBusinessBySlug('one', reply({ success: true, data: { ...business, ...fields, gallery } }));
      assert.deepEqual(result?.gallery, []);
    }
  }
});

test('malformed success envelopes and gallery remain operational errors', async () => {
  for (const data of [null, {}, { success: false, data: business }, { success: true, data: null },
    { success: true, data: { ...business, status: 'PENDING' } },
    ...['bad', {}, [null], [{ id: 'bad' }]].map((gallery) => ({ success: true, data: { ...business, gallery } }))]) {
    await assert.rejects(fetchBusinessBySlug('one', reply(data)), /Invalid business detail response/);
  }
  await assert.rejects(fetchBusinessBySlug('one', async () => new Response('not json')), /Invalid business detail response/);
});

test('detail error UI offers retry and catalog without exposing backend diagnostics', () => {
  const markup = renderToStaticMarkup(<BusinessDetailError reset={() => {}} />);
  assert.match(markup, /role="alert"/);
  assert.match(markup, /Reintentar/);
  assert.match(markup, /href="\/"/);
  assert.doesNotMatch(markup, /no encontrado|migration|supabase/i);
});

test('page and metadata retain awaited Next15 params and authentic notFound branch', () => {
  const source = readFileSync(new URL('../app/emprendimientos/[slug]/page.tsx', import.meta.url), 'utf8');
  assert.match(source, /params: Promise<\{ slug: string \}>/);
  assert.equal(source.match(/const \{ slug \} = await params/g)?.length, 2);
  assert.match(source, /if \(!business\) \{\s*notFound\(\)/);
});
