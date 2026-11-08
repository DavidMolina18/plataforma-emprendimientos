/**
 * Integration test script for the apps/api public endpoints.
 *
 * Run (API must be up; the `pnpm dev` server on :4000 works):
 *   pnpm --filter @plataforma/api tsx src/scripts/test-endpoints.ts
 *
 * What it does:
 *   - Drives GET /auth/me, POST /businesses/upload, POST /businesses,
 *     GET /businesses, GET /businesses/:slug and
 *     PATCH /businesses/:id/status end-to-end with their negative cases.
 *   - Creates its own fixtures (test user via the register HTTP endpoint,
 *     test category via the service-role key from apps/api/.env) and deletes
 *     everything it created (business row, storage objects, profile, auth
 *     user, temp category) before exiting.
 *   - Prints one numbered SUCCESS/FAILED line per check plus a final summary;
 *     exits with code 1 if any check failed, 0 otherwise.
 */
import 'dotenv/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@plataforma/shared';

const BASE_URL = process.env.TEST_BASE_URL ?? 'http://localhost:4000';
const STAMP = Date.now().toString(36);
const TEST_PASSWORD = 'Verify1234';

// ---------------------------------------------------------------------------
// Env
// ---------------------------------------------------------------------------
const SUPABASE_URL = (process.env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('FAILED  setup/env - SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing (check apps/api/.env)');
  process.exit(1);
}

// Two disjoint clients mirror src/config/supabase.ts: auth lifecycle calls go
// to authAdmin (its session is never reused for REST) while fixtures and
// storage cleanup go to dbAdmin (no auth method is ever invoked on it) —
// after a signIn-like call the same client would leak the user JWT into REST
// and RLS would hide rows from service-role queries.
const dbAdmin: SupabaseClient<Database> = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const authAdmin: SupabaseClient<Database> = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ---------------------------------------------------------------------------
// Reporting
// ---------------------------------------------------------------------------
interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: unknown;
}

const results: { name: string; ok: boolean; detail: string }[] = [];
let step = 0;

function record(name: string, ok: boolean, detail = ''): void {
  step += 1;
  results.push({ name, ok, detail });
  console.log(`[${String(step).padStart(2, '0')}] ${ok ? 'SUCCESS' : 'FAILED'}  ${name}${detail ? ` - ${detail}` : ''}`);
}

function truncate(value: unknown, max = 300): string {
  if (value == null) return 'null';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return (text ?? 'null').slice(0, max);
}

async function callApi(path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${BASE_URL}${path}`, init);
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* leave as null for non-JSON bodies */
  }
  return { status: res.status, body };
}

async function postJson(path: string, token?: string, payload?: unknown): Promise<{ status: number; body: unknown }> {
  return callApi(path, {
    method: 'POST',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    body: payload == null ? undefined : JSON.stringify(payload),
  });
}

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------
interface CleanupTask {
  label: string;
  run: () => Promise<void>;
}
const cleanupTasks: CleanupTask[] = [];

function registerCleanup(label: string, run: () => Promise<void>): void {
  cleanupTasks.push({ label, run });
}

async function runCleanup(): Promise<string[]> {
  const leftovers: string[] = [];
  // Forward order (registration order): business row first (owner/profile FK),
  // then profile, auth user, storage and finally the temp category. Running
  // in reverse would violate the FK chain (categories <- businesses).
  for (let i = 0; i < cleanupTasks.length; i += 1) {
    const task = cleanupTasks[i];
    if (!task) continue;
    try {
      await task.run();
      console.log(`cleaned       ${task.label}`);
    } catch (err) {
      leftovers.push(task.label);
      console.log(`CLEANUP FAILED  ${task.label} - ${truncate(err)}`);
    }
  }
  return leftovers;
}

// Minimal real images (1x1) so multer's mimetype filter and the storage upload
// both behave exactly as with user-provided files.
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const JPEG_BYTES = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nI' +
    'CIsIxwcKDcpLDAxNDQ0Hyc5PTgyPDs0NDT/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAA' +
    'AAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0K' +
    'xwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eX' +
    'qDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6' +
    'erx8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q=',
  'base64',
);

function storagePathFromUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const marker = '/object/public/business-assets/';
  const idx = url.indexOf(marker);
  return idx >= 0 ? url.slice(idx + marker.length) : null;
}

function asRows(body: unknown): Array<Record<string, unknown>> {
  const data = (body as ApiEnvelope<unknown> | null)?.data;
  return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
}

function dataOf(body: unknown): Record<string, unknown> | null {
  const data = (body as ApiEnvelope<unknown> | null)?.data;
  return data != null && typeof data === 'object' ? (data as Record<string, unknown>) : null;
}

function successOf(body: unknown): boolean {
  return (body as ApiEnvelope<unknown> | null)?.success === true;
}

// ---------------------------------------------------------------------------
// Main flow
// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  const owner = {
    email: `e2e-${STAMP}@example.com`,
    name: `E2E Owner ${STAMP}`,
    id: '',
  };
  const business = {
    id: '',
    slug: '',
    name: `Aurora Cafe ${STAMP}`,
    payload: () => ({
      name: `Aurora Cafe ${STAMP}`,
      tagline: 'Integration test cafe',
      story: 'Business created by the end-to-end integration script.',
      whatsapp: '+14155551234',
      categoryId,
    }),
  };
  let categoryId = '';
  let token = '';
  const uploadedPaths: string[] = [];

  // Registry order = creation order; runCleanup walks it in reverse so the
  // business row (FK owner -> profile) is removed before profile/auth rows.
  registerCleanup('businesses row', async () => {
    if (!business.id) return;
    const { error } = await dbAdmin.from('businesses').delete().eq('id', business.id);
    if (error) throw error;
  });
  registerCleanup('profile row', async () => {
    if (!owner.id) return;
    const { error } = await dbAdmin.from('profiles').delete().eq('id', owner.id);
    if (error) throw error;
  });
  registerCleanup('auth user', async () => {
    if (!owner.id) return;
    const { error } = await authAdmin.auth.admin.deleteUser(owner.id);
    if (error) throw error;
  });

  // -- 00 health ------------------------------------------------------------
  let healthy = false;
  try {
    const health = await callApi('/health');
    const healthBody = health.body != null && typeof health.body === 'object' ? (health.body as Record<string, unknown>) : null;
    const healthState = healthBody?.status;
    healthy = health.status === 200 && (healthState === 'ok' || healthState === 'healthy' || healthState === 'up');
    record('health GET /health', healthy, healthy ? `HTTP ${health.status} status=${String(healthState)}` : `HTTP ${health.status} body=${truncate(health.body)}`);
  } catch (err) {
    record('health GET /health', false, `connect error - ${truncate(err)}`);
  }
  if (!healthy) {
    console.error('\nStart the API first (pnpm dev) and re-run this script.');
    process.exitCode = 1;
    return;
  }

  // -- fixture: category (reuse existing, else create a temp one) ------------
  const { data: existingCategories } = await dbAdmin.from('categories').select('id').limit(1);
  const existingId = existingCategories?.[0]?.id;
  if (existingId) {
    categoryId = existingId;
    record('fixture category', true, `reusing existing category ${categoryId}`);
  } else {
    const slug = `test-cat-${STAMP}`;
    const { data: createdCategory, error: categoryError } = await dbAdmin
      .from('categories')
      .insert({ name: 'Test Category', slug })
      .select('id')
      .single();
    if (categoryError || !createdCategory) {
      record('fixture category', false, `create failed - ${truncate(categoryError)}`);
      process.exitCode = 1;
      return;
    }
    categoryId = (createdCategory as { id: string }).id;
    registerCleanup('temp category', async () => {
      const { error } = await dbAdmin.from('categories').delete().eq('id', categoryId);
      if (error) throw error;
    });
    record('fixture category', true, `created temp category ${categoryId}`);
  }

  // -- 01 register (HTTP endpoint creates user + profile) --------------------
  const reg = await postJson('/api/v1/auth/register', undefined, {
    name: owner.name,
    email: owner.email,
    password: TEST_PASSWORD,
  });
  const regData = dataOf(reg.body);
  const regUser = regData?.user ?? null;
  const regId = regUser != null && typeof regUser === 'object' ? ((regUser as Record<string, unknown>).id as string | undefined) : undefined;
  if (reg.status === 201 && successOf(reg.body) && regId) {
    owner.id = regId;
    record('register POST /api/v1/auth/register', true, `user ${regId}`);
  } else {
    record('register POST /api/v1/auth/register', false, `HTTP ${reg.status} body=${truncate(reg.body)}`);
    process.exitCode = 1;
    await runCleanup();
    return;
  }

  // -- 02 login (establishes that register is followed by a working session) -
  const login = await postJson('/api/v1/auth/login', undefined, {
    email: owner.email,
    password: TEST_PASSWORD,
  });
  const loginData = dataOf(login.body);
  const loginToken = loginData?.accessToken;
  if (login.status === 200 && successOf(login.body) && typeof loginToken === 'string') {
    token = loginToken;
    record('login POST /api/v1/auth/login', true, `accessToken length ${token.length}, user ${String(dataOf(login.body)?.user != null ? (dataOf(login.body)?.user as Record<string, unknown>).id : '?')}`);
  } else {
    record('login POST /api/v1/auth/login', false, `HTTP ${login.status} body=${truncate(login.body)}`);
    process.exitCode = 1;
    await runCleanup();
    return;
  }

  // -- 03 GET /api/v1/auth/me -------------------------------------------------
  const me = await callApi('/api/v1/auth/me', { headers: { Authorization: `Bearer ${token}` } });
  const meData = dataOf(me.body);
  const meProfile = (meData?.user ?? meData) as Record<string, unknown> | null | undefined;
  const meOk = me.status === 200 && successOf(me.body) && meProfile?.id === owner.id;
  record(
    'me GET /api/v1/auth/me',
    meOk === true,
    meOk === true
      ? `profile ${String(meProfile?.id)} name=${String(meProfile?.name ?? '?')} role=${String(meProfile?.role ?? '?')}`
      : `HTTP ${me.status} body=${truncate(me.body)}`,
  );

  const meNoAuth = await callApi('/api/v1/auth/me');
  record('me without token rejected', meNoAuth.status === 401, `HTTP ${meNoAuth.status} body=${truncate(meNoAuth.body)}`);

  // -- 04 POST /api/v1/businesses/upload -------------------------------------
  const uploadForm = new FormData();
  uploadForm.append('logo', new File([PNG_BYTES], 'logo.png', { type: 'image/png' }), 'logo.png');
  uploadForm.append('cover', new File([JPEG_BYTES], 'cover.jpg', { type: 'image/jpeg' }), 'cover.jpg');
  const upload = await callApi('/api/v1/businesses/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: uploadForm,
  });
  const uploadData = dataOf(upload.body);
  const logoUrl = uploadData?.logoUrl;
  const coverUrl = uploadData?.coverUrl;
  const uploadOk =
    upload.status === 200 &&
    successOf(upload.body) &&
    typeof logoUrl === 'string' &&
    typeof coverUrl === 'string' &&
    logoUrl.includes('/object/public/business-assets/') &&
    coverUrl.includes('/object/public/business-assets/');
  record('upload logo+cover returns public URLs', uploadOk === true, uploadOk === true ? `logoUrl=${String(logoUrl)}` : `HTTP ${upload.status} body=${truncate(upload.body)}`);

  const logoPath = storagePathFromUrl(logoUrl);
  const coverPath = storagePathFromUrl(coverUrl);
  if (logoPath) uploadedPaths.push(logoPath);
  if (coverPath) uploadedPaths.push(coverPath);
  registerCleanup('storage objects', async () => {
    if (uploadedPaths.length === 0) return;
    const { error } = await dbAdmin.storage.from('business-assets').remove(uploadedPaths);
    if (error) throw error;
  });

  const corruptForm = new FormData();
  corruptForm.append('logo', new File([Buffer.alloc(64, 0)], 'broken.png', { type: 'image/png' }), 'broken.png');
  const corruptUpload = await callApi('/api/v1/businesses/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: corruptForm,
  });
  record(
    'upload corrupt image rejected',
    corruptUpload.status === 400,
    `HTTP ${corruptUpload.status} body=${truncate(corruptUpload.body)}`,
  );

  const emptyUpload = await callApi('/api/v1/businesses/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: new FormData(),
  });
  const emptyData = dataOf(emptyUpload.body);
  record(
    'upload without files succeeds',
    emptyUpload.status === 200 && successOf(emptyUpload.body),
    `HTTP ${emptyUpload.status} body=${truncate(emptyUpload.body)}`,
  );

  const uploadNoAuth = await callApi('/api/v1/businesses/upload', {
    method: 'POST',
    body: new FormData(),
  });
  record('upload without token rejected', uploadNoAuth.status === 401, `HTTP ${uploadNoAuth.status}`);

  // -- 05 POST /api/v1/businesses ---------------------------------------------
  const createRes = await postJson('/api/v1/businesses', token, business.payload());
  const created = dataOf(createRes.body);
  const slugOk = typeof created?.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(created.slug) && created.slug.startsWith('aurora-cafe');
  const createdOk =
    createRes.status === 201 &&
    successOf(createRes.body) &&
    typeof created?.id === 'string' &&
    created?.status === 'PENDING' &&
    created?.owner_id === owner.id &&
    slugOk === true;
  if (createdOk === true) {
    business.id = String(created?.id);
    business.slug = String(created?.slug);
  }
  record(
    'create returns PENDING business with slug + owner',
    createdOk === true,
    createdOk === true ? `id=${business.id} slug=${business.slug} status=${String(created?.status)}` : `HTTP ${createRes.status} body=${truncate(createRes.body)}`,
  );
  if (!business.id) {
    process.exitCode = 1;
    await runCleanup();
    return;
  }

  const createNoAuth = await postJson('/api/v1/businesses', undefined, business.payload());
  record('create without token rejected', createNoAuth.status === 401, `HTTP ${createNoAuth.status}`);

  const createInvalid = await postJson('/api/v1/businesses', token, {
    ...business.payload(),
    whatsapp: 'not-a-phone',
  });
  record('create invalid whatsapp rejected', createInvalid.status === 400, `HTTP ${createInvalid.status} body=${truncate(createInvalid.body)}`);

  // -- 06 GET /api/v1/businesses (public, only APPROVED) -----------------------
  const listBefore = await callApi('/api/v1/businesses');
  const rowsBefore = asRows(listBefore.body);
  const hiddenPending = listBefore.status === 200 && !rowsBefore.some((row) => row.id === business.id);
  record('list hides PENDING business', hiddenPending === true, `HTTP ${listBefore.status} rows=${rowsBefore.length}`);

  const detailPending = await callApi(`/api/v1/businesses/${business.slug}`);
  record('slug detail 404 while PENDING', detailPending.status === 404, `HTTP ${detailPending.status} body=${truncate(detailPending.body)}`);

  // -- 07 PATCH status ---------------------------------------------------------
  const patchUrl = `/api/v1/businesses/${business.id}/status`;
  const patchCall = (status: string): Promise<{ status: number; body: unknown }> =>
    callApi(patchUrl, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });

  const patchNoAuth = await callApi(patchUrl, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'APPROVED' }),
  });
  record('patch without token rejected', patchNoAuth.status === 401, `HTTP ${patchNoAuth.status}`);

  const patchForbidden = await patchCall('APPROVED');
  record('patch rejected for non-admin', patchForbidden.status === 403, `HTTP ${patchForbidden.status} body=${truncate(patchForbidden.body)}`);

  const { error: promoteError } = await dbAdmin.from('profiles').update({ role: 'ADMIN' }).eq('id', owner.id);
  record('fixture promote to ADMIN', !promoteError, promoteError ? truncate(promoteError) : 'role=ADMIN');

  const patchInvalid = await patchCall('PENDING');
  record('patch invalid status rejected', patchInvalid.status === 400, `HTTP ${patchInvalid.status} body=${truncate(patchInvalid.body)}`);

  const patchRejected = await patchCall('REJECTED');
  const rejectedData = dataOf(patchRejected.body);
  record(
    'patch REJECTED as admin',
    patchRejected.status === 200 && successOf(patchRejected.body) && rejectedData?.status === 'REJECTED',
    `HTTP ${patchRejected.status} body=${truncate(patchRejected.body)}`,
  );

  const patchApproved = await patchCall('APPROVED');
  const approvedData = dataOf(patchApproved.body);
  record(
    'patch APPROVED as admin',
    patchApproved.status === 200 && successOf(patchApproved.body) && approvedData?.status === 'APPROVED',
    `HTTP ${patchApproved.status} body=${truncate(patchApproved.body)}`,
  );

  // -- 08 public visibility after approval -------------------------------------
  const listAfter = await callApi('/api/v1/businesses');
  const rowsAfter = asRows(listAfter.body);
  const nowVisible = listAfter.status === 200 && rowsAfter.some((row) => row.id === business.id);
  record('list includes APPROVED business', nowVisible === true, `HTTP ${listAfter.status} rows=${rowsAfter.length}`);

  const listFiltered = await callApi(`/api/v1/businesses?categoryId=${categoryId}`);
  const rowsFiltered = asRows(listFiltered.body);
  record(
    'list filters by categoryId',
    listFiltered.status === 200 && rowsFiltered.some((row) => row.id === business.id),
    `HTTP ${listFiltered.status} rows=${rowsFiltered.length}`,
  );

  const listMiss = await callApi(`/api/v1/businesses?categoryId=${crypto.randomUUID()}`);
  record(
    'list unknown categoryId returns empty',
    listMiss.status === 200 && asRows(listMiss.body).length === 0,
    `HTTP ${listMiss.status} rows=${asRows(listMiss.body).length}`,
  );

  // -- 09 GET /:slug with atomic views_count increments -------------------------
  const detail1 = await callApi(`/api/v1/businesses/${business.slug}`);
  const detail2 = await callApi(`/api/v1/businesses/${business.slug}`);
  const view1 = dataOf(detail1.body);
  const view2 = dataOf(detail2.body);
  const views1 = view1?.views_count;
  const views2 = view2?.views_count;
  const cat1 = view1?.category != null && typeof view1.category === 'object' ? (view1.category as Record<string, unknown>).id : undefined;
  const cat2 = view2?.category != null && typeof view2.category === 'object' ? (view2.category as Record<string, unknown>).id : undefined;
  const detailsOk = detail1.status === 200 && detail2.status === 200 && view1?.id === business.id && view2?.id === business.id;
  record('slug detail returns APPROVED business', detailsOk === true, detailsOk === true ? `slug=${business.slug}` : `HTTP ${detail1.status}/${detail2.status} body=${truncate(detail1.body)}`);

  // Select may run before or after the increment; both (null -> 1) and (+1)
  // prove that exactly one increment landed per view.
  const incrementOk =
    (typeof views1 === 'number' && typeof views2 === 'number' && views2 === views1 + 1) ||
    (views1 === null && views2 === 1);
  record(
    'views_count incremented atomically per view',
    incrementOk === true,
    `views: ${String(views1)} -> ${String(views2)}`,
  );

  const categoryJoinedOk = cat1 === categoryId && cat2 === categoryId;
  record('slug detail includes its category', categoryJoinedOk === true, `category: ${String(cat1)}`);

  // -- summary + cleanup --------------------------------------------------------
  const failed = results.filter((r) => !r.ok);
  console.log('\n================ SUMMARY ================');
  console.log(`passed: ${results.length - failed.length} / ${results.length}`);
  if (failed.length > 0) {
    for (const item of failed) {
      console.log(`FAILED  ${item.name} - ${item.detail}`);
    }
  }
  const leftovers = await runCleanup();
  if (leftovers.length > 0) {
    console.log(`WARNING: cleanup failed for ${leftovers.length} fixture(s): ${leftovers.join(', ')}`);
    if (process.exitCode !== 1) process.exitCode = 1;
  }
  if (failed.length > 0) process.exitCode = 1;
}

main().catch(async (err) => {
  console.error(`\nFATAL ${truncate(err)}`);
  process.exitCode = 1;
  try {
    await runCleanup();
  } catch (cleanupError) {
    console.error(`cleanup error - ${truncate(cleanupError)}`);
  }
});
