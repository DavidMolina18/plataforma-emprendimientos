import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { RequestHandler } from 'express';

let failedTable: string | undefined;
let failure: unknown;
let initFailure = false;
let missingCount = false;
let noBusiness = false;
let viewsFailure = false;
let thrownTable: string | undefined;
let galleryData: unknown = [];
let historicalViews: unknown = 3;
let historicalClicks: unknown = 2;
let throwViews = false;
const diagnosticEnv = { NODE_ENV: 'production' };
const envBoundary = require.resolve('../../config/env');
require.cache[envBoundary] = {
  id: envBoundary, filename: envBoundary, loaded: true,
  exports: { env: diagnosticEnv, isDevelopment: false },
} as NodeModule;
const boundary = require.resolve('../../config/supabase');
require.cache[boundary] = {
  id: boundary, filename: boundary, loaded: true,
  exports: {
    getSupabaseDbAdmin() {
      if (initFailure) throw failure;
      return {
        from(table: string) {
          let projection = '';
          const result = () => ({
            data: table === 'businesses' ? noBusiness ? null : { id: 'fixture', views_count: historicalViews } : galleryData,
            error: table === failedTable || (viewsFailure && projection === 'views_count') ? failure : null,
            count: missingCount ? null : historicalClicks,
          });
          const query: any = {
            select: (value: string) => { projection = value; return query; }, eq: () => query, order: () => query,
            limit: () => query, is: () => query,
            maybeSingle: async () => {
              if (throwViews && projection === 'views_count') throw failure;
              return result();
            },
            then: (yes: any, no: any) => (table === thrownTable ? Promise.reject(failure) : Promise.resolve(result())).then(yes, no),
          };
          return query;
        },
      };
    },
  },
} as NodeModule;
const { getMyBusiness } = require('./business.controller') as typeof import('./business.controller');
const { getBusinessAnalytics } = require('./business.analytics') as typeof import('./business.analytics');
const { featureError } = require('./business.gallery') as typeof import('./business.gallery');

beforeEach(() => {
  failedTable = undefined;
  initFailure = missingCount = noBusiness = false;
  viewsFailure = false;
  thrownTable = undefined;
  galleryData = [];
  historicalViews = 3;
  historicalClicks = 2;
  throwViews = false;
  diagnosticEnv.NODE_ENV = 'production';
  failure = {
    code: '42P01', message: 'relation "public.business_gallery" does not exist',
    details: 'column "deleted_at" does not exist', hint: 'permission denied for table business_gallery',
  };
});

async function invoke(handler: RequestHandler, authenticated = true) {
  const logs: unknown[][] = [];
  const original = console.error;
  console.error = (...args) => { logs.push(args); };
  try {
    const outcome: any = await new Promise((resolve) => {
      handler({ user: authenticated ? { id: 'private-owner' } : undefined } as any,
        { json: (body: unknown) => resolve({ body }), status() { return this; } } as any,
        (error) => resolve({ error }));
    });
    return { ...outcome, logs };
  } finally {
    console.error = original;
  }
}

test('both loading GETs log safe client-init and business-query failures once', async () => {
  for (const [handler, route] of [
    [getMyBusiness, '/businesses/me'], [getBusinessAnalytics, '/businesses/me/analytics'],
  ] as const) {
    for (const stage of ['client-init', 'business']) {
      initFailure = stage === 'client-init';
      failedTable = stage === 'business' ? 'businesses' : undefined;
      const result = await invoke(handler);
      assert.equal(result.error.statusCode, 500);
      assert.equal(result.error.message, 'Database relation unavailable');
      assert.equal(result.logs.length, 1);
      assert.deepEqual(result.logs[0], [handler === getBusinessAnalytics ? '[GET /me/analytics] Error:' : '[business-owner-read] failed', { route, stage, ...failure as object }]);
    }
  }
});

test('optional history errors preserve the real gallery; required gallery errors stay errors', async () => {
  galleryData = [{ id: 'real-gallery-row' }];
  for (const mode of ['returned', 'thrown']) {
    failedTable = mode === 'returned' ? 'whatsapp_clicks' : undefined;
    thrownTable = mode === 'thrown' ? 'whatsapp_clicks' : undefined;
    const partial = await invoke(getBusinessAnalytics);
    assert.deepEqual(partial.body.data, { views_count: 3, gallery: galleryData });
    assert.equal(partial.logs[0][0], '[GET /me/analytics] Error:');
    assert.equal((partial.logs[0][1] as any).stage, 'whatsapp-count');
    assert.equal(partial.logs.length, 1);
    failedTable = mode === 'returned' ? 'business_gallery' : undefined;
    thrownTable = mode === 'thrown' ? 'business_gallery' : undefined;
    const required = await invoke(getBusinessAnalytics);
    assert.equal(required.error.statusCode, 500);
    assert.equal((required.logs[0][1] as any).stage, 'gallery');
  }
  failedTable = undefined;
  thrownTable = undefined;
  missingCount = true;
  viewsFailure = true;
  const result = await invoke(getBusinessAnalytics);
  assert.deepEqual(result.body.data, { gallery: galleryData });
  assert.deepEqual(result.logs.map((log: any) => log[1].stage), ['legacy-views', 'missing-count']);
  assert.doesNotMatch(JSON.stringify(result.body), /views_count|total_whatsapp_clicks/);
});

test('null or malformed gallery collections never become successful empty galleries', async () => {
  for (const invalid of [null, undefined, {}]) {
    galleryData = invalid;
    const result = await invoke(getBusinessAnalytics);
    assert.equal(result.error.statusCode, 500);
    assert.equal(result.body, undefined);
  }
});

test('historical reads are independent and invalid or absent metrics never become zero', async () => {
  throwViews = true;
  const thrownViews = await invoke(getBusinessAnalytics);
  assert.deepEqual(thrownViews.body.data, { total_whatsapp_clicks: 2, gallery: [] });
  assert.equal((thrownViews.logs[0][1] as any).stage, 'legacy-views');
  throwViews = false;
  for (const count of [undefined, null, -1, NaN, Infinity, '3']) {
    historicalViews = historicalClicks = count;
    const result = await invoke(getBusinessAnalytics);
    assert.deepEqual(result.body.data, { gallery: [] });
    assert.equal(result.logs.length, 2);
  }
});

test('unknown diagnostics and user/credential/file/transport content never escape logs or client errors', async () => {
  const sentinels = [
    'Bearer private-token', 'eyJhbGci.private.signature', 'person@example.invalid',
    'private-user-value', 'private-file.png', 'https://private.example/secret',
    'a1234567-1234-4234-8234-123456789abc', 'SUPABASE_SERVICE_ROLE_KEY=secret', '\nprivate-stack',
  ];
  for (const sentinel of sentinels) {
    failure = { code: sentinel, message: sentinel, details: sentinel, hint: sentinel };
    for (const handler of [getMyBusiness, getBusinessAnalytics]) {
      failedTable = 'businesses';
      const result = await invoke(handler);
      const fields = result.logs[0][1];
      assert.deepEqual(fields, {
        route: handler === getMyBusiness ? '/businesses/me' : '/businesses/me/analytics',
        stage: 'business', code: '[redacted]', message: '[redacted]', details: '[redacted]', hint: '[redacted]',
      });
      assert.ok(!JSON.stringify({ logs: result.logs, message: result.error.message }).includes(sentinel));
    }
  }
  failure = new Error('private-transport-stack');
  initFailure = true;
  const thrown = await invoke(getBusinessAnalytics);
  assert.doesNotMatch(JSON.stringify(thrown.logs), /private-transport-stack|stack/);
});

test('strict templates reject extra text, unknown identifiers, long and non-string fields', async () => {
  for (const message of [
    'relation "public.secret_data" does not exist', 'column "deleted_at" does not exist\nprivate',
    'column "deleted_at" does not exist\n',
    'relation "public.business_gallery" does not exist private', 'x'.repeat(241), { secret: 'private' },
  ]) {
    failure = { code: 'XX000', message, details: null, hint: 3 };
    failedTable = 'businesses';
    const result = await invoke(getMyBusiness);
    assert.equal((result.logs[0][1] as any).message, '[redacted]');
    assert.equal((result.logs[0][1] as any).details, null);
    assert.equal((result.logs[0][1] as any).hint, '[redacted]');
  }
});

test('successful, absent and unauthenticated owner reads do not emit failure diagnostics', async () => {
  for (const handler of [getMyBusiness, getBusinessAnalytics]) {
    const success = await invoke(handler);
    assert.equal(success.body.success, true);
    assert.deepEqual(success.logs, []);
    const denied = await invoke(handler, false);
    assert.equal(denied.error.statusCode, 401);
    assert.deepEqual(denied.logs, []);
  }
  noBusiness = true;
  assert.deepEqual((await invoke(getBusinessAnalytics)).body, { success: true, data: null });
});

test('feature errors distinguish categories without asserting migration or exposing original text', () => {
  const cases = [
    ['PGRST202', 'Database function unavailable in schema cache'],
    ['PGRST204', 'Database column unavailable in schema cache'],
    ['PGRST205', 'Database table unavailable in schema cache'],
    ['42P01', 'Database relation unavailable'],
    ['42883', 'Database function unavailable'],
    ['42703', 'Database column unavailable'],
    ['42501', 'Database operation not permitted'],
    ['XX000', 'WhatsApp/gallery database operation failed'],
    ['toString', 'WhatsApp/gallery database operation failed'],
  ];
  for (const [code, message] of cases) {
    const error = featureError({ code, message: 'private-original' });
    assert.equal(error.statusCode, 500);
    assert.equal(error.message, message);
    assert.doesNotMatch(error.message, /private-original|migration|0002/);
  }
});

test('development preserves exact safe original database templates and static gallery query', async () => {
  diagnosticEnv.NODE_ENV = 'development';
  failedTable = 'business_gallery';
  const fixtures = [
    { code: 'PGRST204', message: "Could not find the 'deleted_at' column of 'business_gallery' in the schema cache" },
    { code: 'PGRST205', message: "Could not find the table 'public.business_gallery' in the schema cache",
      hint: "Perhaps you meant the table 'public.businesses'" },
    { code: 'PGRST202', message: 'Could not find the public.public_business_gallery(target_business) function in the schema cache' },
    { code: 'PGRST202', message: 'Could not find the function public.public_business_gallery with parameters target_business in the schema cache',
      details: 'Searched for the function public.public_business_gallery with parameters target_business or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache.',
      hint: 'Perhaps you meant to call the function public.public_business_gallery' },
    { code: 'PGRST202', message: 'Could not find the function public.public_business_gallery without parameters in the schema cache',
      details: 'Searched for the function public.public_business_gallery without parameters, but no matches were found in the schema cache.' },
    { code: '42703', message: 'column business_gallery.deleted_at does not exist',
      hint: 'Perhaps you meant to reference the column "business_gallery.created_at".' },
    { code: '42703', message: 'column "public.business_gallery.deleted_at" does not exist' },
    { code: '42501', message: 'permission denied for table business_gallery' },
    { code: '42501', message: 'permission denied for schema public' },
    { code: '42501', message: 'permission denied for function public.public_business_gallery' },
    { code: '42P01', message: 'relation "public.business_gallery" does not exist' },
    { code: '42883', message: 'function public.public_business_gallery(uuid) does not exist' },
  ];
  for (const fixture of fixtures) {
    failure = fixture;
    const result = await invoke(getBusinessAnalytics);
    assert.equal(result.error.statusCode, 500);
    assert.equal(result.logs.length, 2);
    assert.equal(result.logs[0][0], '[GET /me/analytics] Error:');
    assert.deepEqual(result.logs[1], ['[ownerReadStep]', {
      route: '/businesses/me/analytics', stage: 'gallery',
      code: fixture.code, message: fixture.message,
      details: fixture.details ?? null, hint: fixture.hint ?? null,
      query: 'business_gallery select id,image_url,caption,display_order where business_id and deleted_at is null order display_order asc,id asc',
    }]);
    assert.doesNotMatch(result.error.message, /public\.|deleted_at|target_business|migration/);
  }
});

test('development stage descriptors cover both routes and optional history without filter values', async () => {
  diagnosticEnv.NODE_ENV = 'development';
  for (const [handler, expected] of [
    [getMyBusiness, 'businesses select *,category:categories(*) where owner_id order created_at desc limit 1 maybeSingle'],
    [getBusinessAnalytics, 'businesses select id where owner_id order created_at desc limit 1 maybeSingle'],
  ] as const) {
    failedTable = 'businesses';
    const business = await invoke(handler);
    assert.equal(business.logs[1][0], '[ownerReadStep]');
    assert.equal((business.logs[1][1] as any).query, expected);
    initFailure = true;
    const init = await invoke(handler);
    assert.equal((init.logs[1][1] as any).query, 'getSupabaseDbAdmin (no query)');
    initFailure = false;
  }
  failedTable = 'whatsapp_clicks';
  viewsFailure = true;
  let result = await invoke(getBusinessAnalytics);
  assert.deepEqual(result.body.data, { gallery: [] });
  assert.deepEqual(result.logs.filter((log: unknown[]) => log[0] === '[ownerReadStep]').map((log: any) => [log[1].stage, log[1].query]), [
    ['legacy-views', 'businesses select views_count where id maybeSingle'],
    ['whatsapp-count', 'whatsapp_clicks select id count exact head where business_id'],
  ]);
  failedTable = undefined;
  missingCount = true;
  result = await invoke(getBusinessAnalytics);
  assert.equal((result.logs[3][1] as any).stage, 'missing-count');
  assert.equal((result.logs[3][1] as any).query, 'whatsapp_clicks select id count exact head where business_id');
  assert.doesNotMatch(JSON.stringify(result.logs), /private-owner|fixture/);
});

test('development still redacts template-shaped unknown identifiers, rows and credentials', async () => {
  diagnosticEnv.NODE_ENV = 'development';
  failedTable = 'business_gallery';
  for (const message of [
    'column private_secret.deleted_at does not exist',
    "Could not find the 'private_secret' column of 'business_gallery' in the schema cache",
    'Could not find the public.public_business_gallery(private_secret) function in the schema cache',
    'Searched for the function public.public_business_gallery with parameters private_secret, but no matches were found in the schema cache.',
    'Perhaps you meant the table \'public.private_secret\'',
    'permission denied for table private_secret',
    'Failing row contains (private_secret).',
    'Bearer private_secret', 'SUPABASE_SERVICE_ROLE_KEY=private_secret',
    'eyJhbGci.private_secret.signature', 'private_secret@example.invalid',
    'https://private.example/private_secret', 'private_secret.png',
    'a1234567-1234-4234-8234-123456789abc', 'x'.repeat(241),
    'column business_gallery.deleted_at does not exist\nprivate_secret',
  ]) {
    failure = { code: '42501', message, details: message, hint: message, stack: 'private_secret' };
    const result = await invoke(getBusinessAnalytics);
    const diagnostic: any = result.logs[1][1];
    assert.equal(diagnostic.code, '42501');
    assert.equal(diagnostic.message, '[redacted]');
    assert.equal(diagnostic.details, '[redacted]');
    assert.equal(diagnostic.hint, '[redacted]');
    const output = JSON.stringify({ logs: result.logs, client: result.error.message });
    assert.doesNotMatch(output, /private_secret/);
    assert.ok(!output.includes(message));
  }
  for (const mode of ['production', 'test']) {
    diagnosticEnv.NODE_ENV = mode;
    const result = await invoke(getBusinessAnalytics);
    assert.equal(result.logs.length, 1);
    assert.equal(result.logs[0][0], '[GET /me/analytics] Error:');
  }
});
