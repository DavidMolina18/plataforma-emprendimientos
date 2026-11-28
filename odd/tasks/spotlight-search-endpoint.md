# Public spotlight search endpoint

Status: T1 and T2 locally verified. No unresolved local failures; parent review and deployment verification remain separate.
Local locator: `odd/tasks/spotlight-search-endpoint.md`.
Full mirror: project `plataforma-emprendimientos`, topic `odd/spotlight-search-endpoint/tasks`.

## Objective and authorized scope

Expose public GET `/api/v1/search` with validated query input, concurrent business RPC/category lookup, and the standard success envelope. Preserve RPC filtering, ordering, and opaque business fields; do not infer an APPROVED filter or implement local ranking.

Parent read the complete preparation document and mirror #189 and explicitly authorized T1 then T2 with one writer. Implementation scope is `apps/api` plus the single required `Database.public.Functions` entry in `packages/shared/src/types/supabase.ts`. Preserve nearby, map, auth, detail, gallery, moderation, and unrelated OpenFreeMap work. No SQL/migrations, frontend changes, broad shared redesign, dependency/lockfile/configuration changes, installs, credentials/environment inspection, live Supabase, remote operations, dev servers, production API builds, commits, SDD, or review certification.

## Exact endpoint contract

```typescript
z.object({
  q: z.string().trim().min(2, 'La búsqueda requiere al menos 2 caracteres').max(80),
  limit: z.coerce.number().int().min(1).max(20).optional().default(8),
});
```

After existing query validation, use `getSupabaseDbAdmin()` and await both operations together with `Promise.all`:

```typescript
supabase.rpc('search_businesses_spotlight', { p_query: q, p_limit: limit });
supabase.from('categories').select('id, name, slug').ilike('name', `%${q}%`).limit(4);
```

Respond HTTP 200 `{ success: true, data: { businesses, categories } }`. Retain non-null result values, business order, duplicates, and unknown fields without mapping to invented row columns. Null results normalize to empty arrays, following existing list/category controllers and the parent's explicit acceptance. Do not add wildcard escaping, extra category filters/order, auth requirements, or business-table fallback. Both returned database errors become `ApiError.internal(error.message)`; rejected operations reach `asyncHandler`/the existing error boundary without a partial success.

## Read-only findings and baseline

- Initial `git status --short` was empty. No nearby/OpenFreeMap modifications were present at inspection; preserve any concurrent changes.
- `apps/api/src/index.ts` mounts categories, auth, businesses, and admin. There is no root dynamic route. Introduce a separate `searchRouter`, export it from `src/modules/index.ts`, and mount `/api/v1/search` in `src/index.ts`; do not put global search under the business `/:slug` route.
- `validate.middleware.ts` writes transformed/defaulted values back to `req.query`; infer a schema output type and use the existing `req.query as unknown as ...` controller convention without an unsafe RPC cast.
- `asyncHandler` forwards rejected promises. Controllers use `ApiError.internal(error.message)` for database response errors; existing error middleware serializes `{ success: false, error }`.
- `getSupabaseDbAdmin()` returns `SupabaseClient<Database>`, separate from auth. `Database.public.Functions` at `packages/shared/src/types/supabase.ts:249` has no spotlight entry. Bounded searches in shared source, apps TS/TSX/SQL, `supabase`, and API SQL found no spotlight definition or return projection.
- The only known RPC signature is the user-supplied name and `{ p_query: string; p_limit: number }`. The parent established an array response; the implemented `Returns: Json[]` describes opaque transport rows, not a claim that SQL RETURNS JSON. No Business/rank/score columns, `any`, broad client casts, or fabricated SQL. Category Row at lines 164-183 has string `id`, `name`, and `slug`.
- Shared package runtime/types resolve through `dist`; a later shared type change requires the existing shared TypeScript build before consumer verification. This is not a production API build.
- Existing `business.nearby.test.ts` demonstrates installed `tsx` + `node:test`, Supabase replacement in `require.cache` before importing production routes, and an isolated loopback Express listener. Do not import `src/index.ts` in tests: it starts the actual application listener. Never run `src/scripts/test-endpoints.ts`.
- TDD is not configured in root/API manifests or tracked configuration filenames; existing ODD explicitly records ordinary functional checks, not mandatory RED-first (`whatsapp-analytics-product-gallery.md:23`, `nearby-businesses-endpoint.md:32`). Keep matching tests with behavior and do not claim a RED cycle.
- Read both injected full skills before work: `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` and `C:/Users/Usuario/.config/opencode/skills/cognitive-doc-design/SKILL.md`. Registry inspected; `skill_resolution: paths-injected`. Bounded read/grep fallback followed the parent's explicit instruction not to use CodeGraph.
- Observed tools: pnpm 12.18.0, tsx 4.23.15, Node 24.13.0. `packages/shared` exists. Baseline shared and API strict typechecks both exited 0 without diagnostics; no test/build was run during preparation.

## T1 — Implement the endpoint and adjacent offline tests

State: locally verified; parent preparation checkpoint satisfied. Null results normalize to empty arrays as accepted by the parent. CodeGraph restored and consulted before source edits.

- [x] Add `apps/api/src/modules/search/search.validation.ts`, `search.controller.ts`, `search.routes.ts`, and `search.test.ts`; update the modules export and API mount. Add only the necessary shared Functions signature.
- [x] Test the exact schema through production routing: trimming; length 2/80 accepted; missing, empty, whitespace-only, one-character, over-80 and structured/repeated q rejected; exact Spanish minimum message; omitted limit defaults to 8; 1/20 accepted; zero, negative, blank, fractional, nonfinite, invalid and over-20 limit rejected. Exercise actual coercion, including scientific/hex/singleton-array behavior, rather than imposing a stricter scalar-only policy.
- [x] Assert exact RPC name/Args, selected category columns, ilike pattern (including unchanged `%`/`_`), category limit 4 independent of business limit, public/no-auth behavior, and raw non-null business result preservation.
- [x] Use deferred mock thenables/promises to prove both lookups start before either resolves; resolve in either order. Do not use sleeps or only assert that both eventually ran.
- [x] Cover empty results, agreed null normalization, independent RPC/category error responses, both rejected-operation paths, no partial success, and no DB effects after validation failure. Mount the production router at `/api/v1/search` in the local harness.
- [x] Run focused tests plus shared/API typechecks, record actual counts/exits and any fixes; update/read back this entire document and mirror before T2.

T1 receipt: `Test-Path` returned True; shared build exited 0; focused tests passed 12/12 with zero failed/cancelled/skipped/todo, exit 0; shared and API strict typechecks each exited 0 without diagnostics. First run passed; no source fixes or RED claim. Expected error logs came only from injected fixtures. Tests use the production error middleware with the env module replaced before import, never loading credentials. Full tracker/mirror readbacks accompany this checkpoint before T2.

Runtime harness: isolated loopback HTTP against the real search router with only mocked database/auth boundaries; no credentials. Rollback: remove only new search files, their export/mount, and the spotlight Functions entry. Keep tests with implementation as one behavior work unit. Approximately 400 authored changed lines is advisory; report honest size, never compress or omit tests to fit.

## T2 — Regressions and final scope receipt

State: locally verified; T1 checkpoint and full document/mirror readbacks completed before T2.

- [x] Run focused search plus all four existing business test files, then both strict typechecks; record exact results rather than copying prior receipts.
- [x] Inspect `git diff --check`, full source diff, `git status --short`, diff names/stat, and authored new-file sizes. Confirm no dynamic collision, unsafe RPC typing, unrelated source change, generated tracked output, SQL, lockfile or configuration change.
- [x] Update this document and full mirror with actual progress, runtime evidence, rollback boundary, unresolved gaps, and next step; read back both. No deployed database or review PASS claim.

T2 receipt: combined five-file test command passed 73/73, zero failed/cancelled/skipped/todo, exit 0. Shared and API strict typechecks each reran with exit 0 and no diagnostics. Negative-path fixture diagnostics are expected; no live clients ran. Tracked whitespace check exited 0; new-source no-index checks exited 1 for differences without whitespace errors (LF/CRLF notices only). Scope inspection found three tracked source files plus four new search files and this tracker, no unrelated changes or tracked build outputs. Source/test size is 295 additions and 1 deletion (296 changed lines), including the 252-line test. CodeGraph reread the new handler/router/schema and indexed test symbols after edits; no source changes followed passing verification.

T2 runtime: same offline production-router/error-middleware HTTP harness plus existing business regressions; deployment behavior is unverified. Rollback: remove only T2 receipt/assertions independently; T1 defines endpoint rollback. Full document/mirror readbacks accompany the final checkpoint.

## Exact checks

From the repository root in PowerShell, installed dependencies only:

```powershell
Test-Path -LiteralPath 'packages/shared'
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/search/search.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/search/search.test.ts src/modules/business/business.nearby.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.spatial.test.ts
pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
git diff --check
git status --short
git diff --stat
git diff --name-only
```

Preparation receipt: only version checks and the two strict typechecks above executed at preparation time; all exited 0. T1/T2 receipts above now record actual implementation test/build results. The shared build was limited to refreshing the existing declaration/runtime package after the authorized signature change.

## Acceptance gaps and next step

Local evidence does not establish deployed RPC availability, actual SQL return type/projection, filtering, grants/RLS, ranking, or search semantics. Preserve that boundary explicitly; opaque JSON typing is a temporary transport constraint, not schema certification. No blocking source-discovery gap prevents a typed opaque pass-through implementation.

Next: parent coordinates review of the locally verified implementation. No review PASS or deployed RPC certification is implied; no commit was created.
