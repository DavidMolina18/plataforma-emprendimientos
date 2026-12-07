# Restore authoritative gallery loading before enabling uploads

Status: reopened GLU-03..08 correction implemented and locally verified; deployed cause, live Storage and mounted-browser behavior remain unverified.

Required ownership/gallery failures still gate mutations. Optional historical views/click failures now preserve the real gallery without invented counts, and uploads/deletes share public-bucket readiness. The requested analytics log prefix retains sanitized diagnostics. No evidence establishes the deployed failure's exact cause; owner/session race protections remain intact.

## Scope and handoff

- Project: `plataforma-emprendimientos`.
- Skills read first at the user-specified absolute paths: `work-unit-commits/SKILL.md`, `cognitive-doc-design/SKILL.md`; both applied.
- CodeGraph: existing `.codegraph/` confirmed after resolving Git root; relevant source explored before filesystem code reads. Specific omitted/trimmed sections were read directly afterward.
- Existing dirty telemetry, auth lifecycle, gallery/session and other work must remain intact. Do not reset, stage, or rewrite unrelated changes.
- TDD: off, supplied by parent/project context; no additional project config establishing that setting was located. Regression checks remain required.
- No credentials or environment values inspected; no live Supabase, remote execution, dev services, installs, commits, native review, or migrations. Parent subsequently authorized ephemeral localhost-only engagement tests with injected auth/DB/Storage; these were executed.
- Existing context references only: `odd/tasks/whatsapp-analytics-product-gallery.md` / mirror #60 and `odd/tasks/web-telemetry-qr.md` / mirror #227. No Engram history search performed.
- Parent read tracker/full mirror #240 and authorized this single writer for GLU-03..08, including narrow diagnostics in getMyBusiness as well as legacy analytics.

## Confirmed route and state map (GLU-01 baseline)

This preserves the pre-implementation diagnostic snapshot and its original line references. Endpoint error handling and upload-field locations changed in the implementation described below.

| Boundary | Exact local behavior and evidence |
| --- | --- |
| Owner scope | `apps/web/src/components/BusinessInsights.tsx:26-46` uses `useOwnerSession(business.id, token, ...)`; identity changes reset draft and effect ownership. Do not undo the recent credential lifecycle correction. |
| Initial read | `owner-gallery.ts:37-50`: `createOwnerGallerySession` calls `fetchMyBusiness(token, signal)` first; an aborted preflight returns null; mismatched owned ID raises 409; only then calls `fetchBusinessAnalytics`. |
| Client endpoints | `apps/web/src/lib/api.ts:112-160`: GET `/api/v1/businesses/me`, then GET `/api/v1/businesses/me/analytics`; bearer auth, credentials omitted, no-store. |
| Route wiring | `apps/api/src/modules/business/business.routes.ts:33,54-57`: `/businesses` router; `/me` -> requireAuth -> getMyBusiness; `/me/analytics` -> analyticsNoStore -> requireAuth -> getBusinessAnalytics. Static legacy route precedes parameterized telemetry route. |
| Owner preflight query | `business.controller.ts:237-252`: businesses `*, category:categories(*)`, owner_id from session, created_at descending, limit 1, maybeSingle. Error becomes ApiError.internal(error.message). |
| Analytics query 1 | `business.analytics.ts:51-58`: businesses `id,views_count`, owner_id from session, created_at descending, limit 1, maybeSingle; absent business returns success/null. |
| Analytics query 2 | `business.analytics.ts:59-61`: whatsapp_clicks `id`, exact HEAD count, business_id filter; null count is an explicit 500, not zero. |
| Analytics query 3 | `business.analytics.ts:62-67`: business_gallery `id,image_url,caption,display_order`, business_id filter, deleted_at IS NULL, display_order then id ascending. Response contains views_count (null -> 0), total_whatsapp_clicks and gallery. |
| Error loss | `business.gallery.ts:20-25`: featureError translates selected codes to a migration-required 500, otherwise generic database-operation 500; original fields are discarded. `middlewares/error.middleware.ts:25-37` logs only the translated ApiError and, in development, its replacement stack. |
| Client error distinction | `api.ts:142-155`: non-OK or invalid/unsuccessful envelope yields status-based safe messages, with reported generic operation text for unlisted statuses. Successful envelope with invalid analytics data instead raises 502 with the distinct Spanish invalid-data text. |
| Disabled gate | `owner-gallery.ts:85-104` sets needsRefresh=true before reading and only clears it on successful read. `BusinessInsights.tsx:46,84-94` disables fieldset for busy/loading/needsRefresh/no data or capacity >=5; submit also requires a selected file. Failed refresh must not permit writes against stale capacity. |
| Telemetry independence | `BusinessAnalyticsPanel.tsx` uses its own period controller and GET `/businesses/:id/analytics`; it is not the gallery's legacy loading endpoint. Do not redirect gallery reads to it. |

The reported text narrows the failure to the shared response/envelope error path, not necessarily the analytics GET alone: `/me` preflight can produce the same message. There is no captured request/status/server payload from the reported environment.

## Local contract comparison

- `apps/api/sql/0002_whatsapp_gallery.sql:4-31` declares every queried click/gallery column, including deleted_at; service_role receives click SELECT and gallery SELECT/UPDATE/DELETE.
- `packages/shared/src/types/supabase.ts:17-75` matches the click/gallery table fields; `packages/shared/src/types/index.ts:14-24` projects the same four gallery fields and analytics counts.
- `api.ts:116-129` validates UUID ID, URL image_url, nullable caption <=200, integer display_order 0..4, gallery <=5, finite nonnegative counts.
- SQL constrains caption <=200, slots 0..4 and unique business/slot. SQL image_url is length-constrained text, not URL-validated; legacy/corrupt rows could therefore fail frontend parsing, but this has not been observed and would produce the distinct invalid-data message.
- No deterministic selected-column mismatch was found against the checked-in migration/shared types. Types and SQL do not prove deployment state.

## Upload and public Storage map

1. `api.ts:163-167`: POST `/api/v1/businesses/:id/gallery`, FormData `image` and optional trimmed `caption`; no manually set multipart Content-Type.
2. `business.routes.ts:63`: requireAuth -> UUID params validation -> requireGalleryOwner -> uploadGalleryMultipart -> uploadGallery.
3. `business.gallery.ts:27-54`: session ownership before buffering (no ADMIN override); Multer memoryStorage, `.single('image')`; fileSize=5*1024*1024, files=1, fields=1, parts=2, fieldSize=800, fieldNameSize=50. MIME allowlist JPEG/PNG/WebP. LIMIT_FILE_SIZE ->413; other Multer errors ->400.
4. `business.gallery.ts:72-95`: strict caption fields and <=200 characters; content signature/MIME validation plus full PNG signature; server-generated scoped path; upload without upsert.
5. Exact bucket: `business-assets`, `apps/api/src/services/storage.service.ts:19`. Gallery objects: `gallery/<business UUID>/<image UUID>.jpg|.png|.webp`.
6. Gallery calls `db.storage.from(BUCKET_NAME)` directly. It does NOT call the private `ensureBucket` used by logo/cover uploads. A pre-existing public bucket is a documented gallery prerequisite, not a newly proven runtime bug.
7. `storage.service.ts:36-60` may create a missing bucket public for logo/cover uploads, but does not verify/change an existing bucket's public flag.
8. `business.gallery.ts:98-131`: add_business_gallery RPC rechecks ownership/capacity; definite rejection compensation and ambiguous outcomes must remain intact. Deletes retain tombstone safety.
9. `0002_whatsapp_gallery.sql` creates metadata tables/RPCs/grants, NOT the Storage bucket or Storage policies. `supabase/` contains only `.temp/`; no local bucket/bootstrap configuration was found there. No inspection of its state/credentials was performed.
10. Public metadata uses public_business_gallery RPC and approved-only projection. Public image serving requires public bucket access; approved-only metadata does not revoke an already known public asset URL.

Storage is not accessed by either owner loading GET. Missing/private bucket can break later upload/display, but cannot directly explain this GET gate failure.

## Diagnosis: evidence versus hypotheses

| Classification | Finding | Bounded response |
| --- | --- | --- |
| Confirmed local diagnostic defect | Underlying DB error and query stage disappear in featureError/global logging. | Add endpoint-local safe structured console.error before translation; test all stages and redaction. |
| Confirmed intended behavior | Failed authoritative load disables mutations; successful recovery reopens the gate. | Keep gate; add explicit regression for failed -> successful read and selected-file submission. |
| Deployment hypothesis | Missing/incomplete 0002, stale schema discovery, effective grants, or service-client/network issue. | Require sanitized evidence and separately authorized destination/session before any deployment action. Do not assert which one occurred. |
| Deployment hypothesis | Existing bucket absent/private or Storage writes denied. | Verify only under separate authorization; not a fix for loading GET. |
| Data hypothesis | Existing invalid URL/caption/order/count fails frontend validation. | Reproduce with controlled fixtures first; never weaken schema or invent empty data to hide failure. |

## Stable tasks for the single authorized writer

- [x] GLU-01 — Map both GETs, exact POST chain, database projections/contracts and bucket setup. Evidence above.
- [x] GLU-02 — Run existing non-server focused checks and an in-memory recovery harness. Results below.
- [x] GLU-03 — Completed correction: exact analytics prefix with existing sanitized route/stage/code/message/details/hint; `/me` privacy behavior unchanged.
- [x] GLU-04 — Completed correction: direct-handler, actual injected router, storage readiness and frontend recovery/callback regressions pass; see final receipts.
- [x] GLU-05 — Completed correction: required ID/gallery reads, independently optional historical metrics, shared injected public-bucket readiness; auth/absence, compensation, ambiguous outcomes and tombstones retained.
- [x] GLU-06 — Completed correction: shared optional metrics, strict gallery parsing, unknown-safe ratio, nonblocking warning outside hidden cards, actual picker/delete callbacks and mutation re-reads verified.
- [x] GLU-07 — Completed correction: focused API/storage/web, complete web source+scripts, shared typecheck/build, API/web typechecks and whitespace checks pass. Mounted-browser/live checks remain pending.
- [x] GLU-08 — Completed correction: tracker and FULL mirror #240 updated with scope, receipts, rollback and limitations; no new tracker or commit.

## Exact logging privacy policy

- Server-side only. Static event label and allowlisted stage enum; fixed route label, never request URL/query/headers/body.
- Whitelist ONLY `code`, `message`, `details`, `hint` from an unknown DB error plus static stage. No error spread, stack, cause, request, user/business/image IDs, caption, file name/path/buffer, Storage URL, row, environment value, access token, refresh token, service key, cookies or Authorization.
- Validate code as a short allowlisted known SQLSTATE/PostgREST code; unknown codes become a fixed marker. Map diagnostic message/details/hint to known-safe templates after strict matching against allowlisted schema/table/column/RPC names. Unknown/dynamic strings must become `[redacted]` or a fixed category, not partially preserved free text.
- Explicitly redact quoted row/value payloads, URLs, email addresses, UUIDs, JWT/Bearer/key-like strings, control characters and multiline content before any safe-template output. Do not rely only on token-shaped regexes: arbitrary user values may appear in database details/hints. Fail closed for unrecognized text.
- Keep non-string/missing fields as null/fixed markers; bound emitted strings (for example 240 characters) and emit no raw JSON fallback. A useful safe message can identify the allowlisted relation/column and failure category without retaining arbitrary original text.
- Missing count/thrown unknown errors use fixed safe diagnostics with stage; do not log raw exception stacks.
- Tests must prove all four sanitized fields appear for recognized safe fixtures, unknown text is redacted, and sentinel tokens/user values/files/env-like values cannot appear in captured console.error or client JSON. Client messages must not expose diagnostics.

## Verification receipts

Executed from `apps/api`:

```text
pnpm exec tsx --test ../web/src/components/owner-gallery.test.ts ../web/src/components/owner-session.test.ts ../web/src/components/product-gallery.test.ts
```

Result: blocked before execution by PowerShell policy on pnpm.ps1. No policy changed.

```text
pnpm.cmd exec tsx --test ../web/src/components/owner-gallery.test.ts ../web/src/components/owner-session.test.ts ../web/src/components/product-gallery.test.ts
```

Result: PASS, 26 tests, 0 failures. Existing tests cover error mapping, malformed analytics response, failed-read gating/recovery, mutation lock, stale requests, ownership/token replacement, cancellation, tombstones and initial disabled static markup.

Executed an inline TypeScript harness via `pnpm.cmd exec tsx` stdin, using only in-memory OwnerGallerySession dependencies: initial gate disabled -> injected failed read stays disabled -> successful refresh returns empty authoritative gallery, clears readError and opens the exact fieldset predicate -> selected synthetic PNG File accepted once -> gate open after refresh. PASS. No DOM, signature/backend upload or live Storage proof.

Original planned next checks (subsequently executed under the implementation authorization; exact receipts below):

```text
# Working directory: apps/api; existing engagement suite starts a loopback server.
# Parent subsequently authorized this isolated injected loopback suite.
pnpm.cmd exec tsx --test src/modules/business/business.engagement.test.ts
# New direct-handler diagnostic test now exists:
pnpm.cmd exec tsx --test src/modules/business/business.analytics.test.ts
# Working directory: repository root
pnpm.cmd --filter @plataforma/api typecheck
pnpm.cmd --filter @plataforma/web typecheck
```

Reuse the executed three-file web command for regression. No package test script or dependency installation is needed; tsx exists in the API package.

## Operational setup reference — not executed

- Existing exact SQL paths: `apps/api/sql/0001_atomic_increment_views.sql`, then `apps/api/sql/0002_whatsapp_gallery.sql`; operational guide: `apps/api/sql/0002_whatsapp_gallery.md`.
- No checked-in bucket-creation SQL command exists for gallery. Authorized operator path: Supabase project -> Storage -> bucket `business-assets`; ensure it exists and is public, and confirm API service-role upload/remove plus public object reading. Do not create broad browser write/delete policies.
- Prepared migration command shapes, NOT executed, and only for an explicitly authorized PostgreSQL destination/session after inspecting state:

```text
psql <AUTHORIZED_POSTGRES_CONNECTION> -f apps/api/sql/0001_atomic_increment_views.sql
psql <AUTHORIZED_POSTGRES_CONNECTION> -f apps/api/sql/0002_whatsapp_gallery.sql
```

- The placeholder is not an HTTP Supabase API URL and must not be filled from ambient credentials. 0002 is NOT idempotent; do not blindly rerun it. No migration command is currently authorized.
- Schema-cache reload, schema/grant inspection, bucket creation/public reconfiguration, Storage smoke tests and browser deployment checks all remain pending separate authorization. No target/session selected or probed.
- Context7 consulted for Supabase public URLs, PostgREST error fields/count parsing, and Multer v2.5.0 configuration/errors. Supabase lookup returned newer v2 docs, not installed-version certification; local checked-in implementation remains the primary behavior evidence.

## Review budget and rollback boundary

One proposed cohesive work unit: safe legacy-load diagnostics plus regression/recovery evidence, aiming below roughly 400 authored changed lines. This is advisory, not permission to compress tests or bypass necessary checks. Split any larger proven-cause correction as its own behavior-plus-tests unit.

Scoped repository-versus-HEAD receipt: five tracked source/test/guide files show 131 additions / 56 deletions; the two new backend files contain 192 lines, totaling 379 lines excluding this task tracker. Existing dirty hunks are included, so this is not a session-only attribution. The tracker is a separate planning/evidence artifact; including its full new-file contents exceeds the advisory 400-line snapshot. No code/tests were compressed or omitted to meet that heuristic; no commit or PR was created.

Rollback only the new `business.owner-read.ts`, `business.analytics.test.ts`, endpoint wrapper hunks in `business.analytics.ts` and `business.controller.ts`, upload-fields extraction/recovery test hunks in `BusinessInsights.tsx`/`owner-gallery.test.ts`, and added operational-guide subsection. Do not revert pre-existing edits to analytics limiter, routes, auth/session ownership, telemetry, API helpers or dashboard. Mounted-browser proof and deployment investigation remain pending.

## Implementation and verification receipts

New code reads only allowlisted error properties. Recognized complete schema templates survive; unknown text, control characters, overlength/non-string fields are redacted. No raw objects/stacks/requests/IDs/user data are logged by the new boundary. Existing public 500 envelope/status remains; `/me` no longer forwards arbitrary database message text to clients. Unrelated pre-existing detail/upload logs in the engagement suite were not modified.

Sanitized fixture example, NOT a claim about the actual environment:

```text
[business-owner-read] failed {
  route: '/businesses/me/analytics', stage: 'gallery', code: '42P01',
  message: 'relation "public.business_gallery" does not exist',
  details: null, hint: null
}
```

Foreground commands/results, working directory `apps/api`:

```text
pnpm.cmd exec tsx --test src/modules/business/business.analytics.test.ts src/modules/business/business.engagement.test.ts
PASS: 35 tests, 0 failures (5 new direct-handler + 30 existing injected loopback tests).
pnpm.cmd exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/owner-gallery.test.ts ../web/src/components/owner-session.test.ts ../web/src/components/product-gallery.test.ts
PASS: 27 tests, 0 failures.
$tests = Get-ChildItem ../web/src -Recurse -File | Where-Object { $_.Name -match '\.test\.tsx?$' } | ForEach-Object { $_.FullName }; pnpm.cmd exec tsx --tsconfig ../web/tsconfig.json --test $tests
PASS: all 37 web test files, 234 tests, 0 failures.
```

Foreground commands/results, working directory repository root:

```text
pnpm.cmd --filter @plataforma/api typecheck
PASS: exit 0.
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
PASS: exit 0.
git diff --check
PASS: exit 0; Git emitted LF/CRLF conversion warnings, no whitespace errors.
```

The loopback suite uses injected auth/DB/Storage and actual HTTP multipart/Multer handling; it verified MIME/signatures/5 MiB, ownership before buffering, five-slot capacity, compensation and tombstone cleanup. It does not execute SQL or certify real Storage/public reading. Full web checks use the installed API tsx and web tsconfig; markup/callback/session assertions do not constitute mounted-browser automation.

GLU-01/02 original 26-test and in-memory harness receipts are retained above. No new library API/dependency was introduced; implementation uses existing project APIs and basic language features, with prior Context7 references retained.

## Requested correction: preparation handoff

This amendment supersedes the earlier diagnostics-only scope, not its evidence or privacy policy. No application source has been changed during this preparation.

### Current evidence versus hypotheses

- User now identifies the failing request as GET `/api/v1/businesses/me/analytics`, HTTP 500. The actual deployed error body/stage remains unknown.
- Verified current source: `business.routes.ts:55` registers `/me/analytics` before `/:id/analytics` at line 56 and `/:slug` at line 67. Do not reorder already-correct routes speculatively; retain explicit HTTP regression coverage.
- Verified current source: `business.analytics.ts:64-71` awaits click counting and throws for errors/missing count before reading gallery at lines 72-77. Existing passing tests explicitly expect this failure. This is a deterministic coupling defect under the newly requested availability behavior, not proof that the deployed failure is a click-table error.
- Verified current source: owner lookup selects `id,views_count`; a missing legacy views column also fails that combined lookup. Gallery success must not depend on that secondary projection.
- Verified current source: `business.owner-read.ts:37` currently uses `[business-owner-read] failed`, not the requested analytics prefix. It already protects sensitive diagnostic content; keep that protection.
- Verified current source: gallery upload bypasses private `ensureBucket`; logo/cover readiness checks existence but not existing-public state, and accepts duplicate creation by message without revalidation. Storage is not used by the failing GET and is a separate prospective upload/delete correction.
- Verified current source: client analytics schema and shared interface require both counts; simply swallowing a count error would still fail client parsing. `clickViewRatio` must not divide an absent count into a fabricated zero.
- Preparation baseline rerun: 35 API/direct-handler + injected loopback tests passed; 27 focused web tests passed, both with zero failures. The loopback suite binds `127.0.0.1` on an ephemeral port and replaces auth/DB/Storage before router imports. No live service was contacted.

### Concrete contract and implementation design

1. Required owner identity: query newest owned business ID without historical columns. Auth/client-init/owner-query failures stay errors; absent owner business stays the existing success/null response. Never recover ownership failure using another business or stale client data.
2. Required gallery: read the existing four-field projection, business filter, active-row filter and deterministic ordering. Returned/thrown gallery errors remain non-200; null/malformed collection is not evidence of an empty gallery and must not become a fabricated successful `[]`. An actual successful empty array is valid.
3. Secondary metrics: after authoritative owner/gallery reads, isolate legacy views and exact WhatsApp count reads independently. On returned/thrown failure or absent/invalid count, log its sanitized stage and omit only that metric. Do not return zero or suppress the gallery error. Preserve valid zero and positive values.
4. Narrow additive wire contract: `BusinessAnalytics.views_count?: number` and `total_whatsapp_clicks?: number`; `gallery` remains required. Omission means unavailable, not zero. Older successful numeric payloads remain valid. This widens typed consumer inputs and needs the shared/client/UI updates in the same work unit; it does not promise that an old deployed strict client can parse a new partial payload. Deploy API/web together. No separate warning field is necessary.
5. Client/UI: make only the two count validators optional while retaining finite/nonnegative constraints and strict gallery validation. Guard ratio computation when either metric is absent. Show an unavailable value and a nonblocking Spanish warning for partial history. Do not substitute a previous fallback view count for an explicitly unavailable current metric. Keep the warning visible even when dashboard hides legacy metric cards.
6. Logging: analytics `ownerReadStep` failures must call `console.error('[GET /me/analytics] Error:', diagnostic)` using the existing sanitized allowlist, fixed route and stage; never raw error/stack/row/request/credentials. `/me` logging remains unchanged. Add a bounded legacy-views stage; avoid duplicate catch-and-log wrappers.
7. Bucket readiness: extract/export a shared helper taking the already-injected Storage boundary. Prefer existing `listBuckets` + `createBucket` APIs: a successful listing establishes absence; create missing `business-assets` with `{ public: true }`; re-read after creation or a creation error to resolve races and verify the winner is the expected public bucket. A listing/auth/transport error is not absence. An existing private bucket fails safely and is NEVER silently made public. Do not use a permanent ready cache that bypasses public-state validation.
8. Invoke readiness after auth/ownership and file validation but before gallery object writes; use the same helper for logo/cover. Validate readiness for deletion after trusted-path checks and before the tombstone transition. Retain existing upload MIME/5 MiB limits, unique scoped paths, one bounded logo/cover retry, definite-rejection compensation, ambiguous insert protection and tombstone cleanup/retry semantics. Readiness errors use fixed safe messages, not raw Storage diagnostics.

Tradeoff: isolating the legacy views projection adds one small database read but prevents an optional views-column failure from masquerading as failed ownership. Per-operation bucket validation adds a metadata call but avoids an indefinitely trusted existence/public cache. No new dependencies or migrations are proposed.

### Work units and impact

| Unit | Source/test scope | Verification and rollback |
| --- | --- | --- |
| Authoritative gallery with optional history | API `business.analytics.ts`, `business.owner-read.ts`; shared `src/types/index.ts`; web `lib/api.ts`, `components/owner-gallery.ts`, `components/BusinessInsights.tsx`; related API/web tests. Routes require a regression, not speculative edits. | Verify required-error/partial-success matrix, exact sanitized prefix, wire parsing, real upload/delete callbacks, five-slot gate, auth/rotation/abort races. Roll back these behavior/contract/test hunks together, preserving unrelated telemetry and prior diagnostics. |
| Shared bucket readiness | `services/storage.service.ts`, `modules/business/business.gallery.ts`, injected engagement Storage mock, focused `services/storage.service.test.ts` if added. | Test public existing, absent creation, concurrent public/private winner, read/create errors, no unrequested privacy conversion, logo/cover/gallery use, pre-write/delete ordering, compensation/tombstones. Roll back readiness helper/integration/test hunks only, not pre-existing storage or gallery safety logic. |

Both units include their tests and this tracker evidence. The 400-line threshold is advisory; do not compress tests or omit cases to fit it. No commit/review is requested.

### Exact correction verification commands

Planned, not yet executed against corrected source. Working directory `apps/api`:

```text
pnpm.cmd exec tsx --test src/modules/business/business.analytics.test.ts src/modules/business/business.engagement.test.ts
pnpm.cmd exec tsx --test src/services/storage.service.test.ts
pnpm.cmd exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/owner-gallery.test.ts ../web/src/components/owner-session.test.ts ../web/src/components/product-gallery.test.ts
```

The storage-test file was subsequently added. The earlier 234-test receipt collected only `src`, not scripts; it was not the complete web suite. Complete collection and remaining commands, working directory repository root:

```text
$webTests = @(Get-ChildItem apps/web/src,apps/web/scripts -Recurse -File | Where-Object { $_.Name -match '\.test\.tsx?$' } | ForEach-Object { $_.FullName }); pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test @webTests
pnpm.cmd --filter @plataforma/shared typecheck
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api typecheck
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

Shared build is needed because the package publishes its local types from `dist/index.d.ts`; no dependency installation is authorized. Keep generated-output receipts distinct from authored changes.

Required runtime matrix: actual mounted router GET `/api/v1/businesses/me/analytics` returns HTTP 200 with real gallery and absent failed history; successful old numeric payload still parses; real gallery error remains HTTP 500 and disables forms; successful load enables picker/submit and delete callback; mutation re-read remains authoritative even when history stays unavailable. Extend existing mocked ephemeral loopback suite and existing callback/session/markup tests; do not claim mounted-browser proof from static markup. No live bucket validation/public URL probe, credentials, environment inspection, services, migrations or remote configuration.

Context7 consulted during this preparation for Supabase Storage bucket retrieval/creation/error handling. Results use current upstream docs, not installed-version certification. The proposed readiness helper deliberately reuses `listBuckets` and `createBucket` already present in checked-in code; validate installed types and injected scenarios during implementation.

Parent confirmed full tracker/mirror read and authorized the single writer for both units. Implementation receipts follow.

## Completed correction and final evidence

### Behavior and files

- `business.analytics.ts`: owner ID lookup first, required ordered active gallery second, then independent historical views/click reads. Missing/null/invalid or returned/thrown historical failures omit the affected numeric field. Required gallery errors/null/malformed collection remain errors, never successful empty data. No auth/owner fallback.
- `business.owner-read.ts`: exact `[GET /me/analytics] Error:` prefix with sanitized diagnostic object; added fixed `legacy-views` stage. Existing `/me` behavior/redaction retained. Correct route order needed no source edit.
- Shared `src/types/index.ts`, web `lib/api.ts` and `owner-gallery.ts`: optional numeric history, unchanged required strict gallery contract and unknown-safe ratio. Old numeric payloads remain accepted; API/web must deploy together for partial payloads.
- `BusinessInsights.tsx`: unavailable metrics display as unknown without stale fallback substitution; warning remains outside legacy-card visibility. Extracted the existing delete button unchanged into `GalleryDeleteButton` to exercise its real callback, matching the existing upload-field testing approach. Warning does not claim the gallery is fresh after a later failed read.
- `storage.service.ts`: exported injected `ensurePublicBusinessBucket`; list, create absent public bucket, re-read successful/failed/thrown creation to validate race winner. Per-operation public validation replaces the permanent readiness cache. Existing private buckets fail with safe actionable operator guidance; no public conversion. Logo/cover reuse it and retain one bounded missing-bucket retry.
- `business.gallery.ts`: readiness after owner/file validation before upload, and after trusted-path validation before delete tombstone. Object compensation, ambiguous insert protection, capacity/MIME/size checks and tombstone retries unchanged.
- Tests: extended `business.analytics.test.ts`, `business.engagement.test.ts`, `owner-gallery.test.ts`; added `services/storage.service.test.ts`. All clients/auth/DB/Storage mocked; only injected router tests bind an ephemeral `127.0.0.1` listener.

### Foreground command receipts

Working directory `apps/api`:

```text
pnpm.cmd exec tsx --test src/modules/business/business.analytics.test.ts src/modules/business/business.engagement.test.ts
PASS: 39 tests, 0 failures (7 direct-handler + 32 injected router tests).
pnpm.cmd exec tsx --test src/services/storage.service.test.ts
PASS: 9 tests, 0 failures.
pnpm.cmd exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/owner-gallery.test.ts ../web/src/components/owner-session.test.ts ../web/src/components/product-gallery.test.ts
PASS: 29 tests, 0 failures.
```

Working directory repository root:

```text
$webTests = @(Get-ChildItem apps/web/src,apps/web/scripts -Recurse -File | Where-Object { $_.Name -match '\.test\.tsx?$' } | ForEach-Object { $_.FullName }); pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test @webTests
PASS: 38 test files, 239 tests, 0 failures, including all 3 script tests.
pnpm.cmd --filter @plataforma/shared typecheck
PASS: exit 0.
pnpm.cmd --filter @plataforma/shared build
PASS: exit 0; local ignored dist output regenerated, not authored source.
pnpm.cmd --filter @plataforma/api typecheck
PASS: exit 0.
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
PASS: exit 0.
git diff --check
PASS: exit 0; LF/CRLF conversion warnings only.
```

Intermediate implementation runs also passed: API 37 tests before two additional regressions; storage 9; focused web 29; complete web 239. These are not additional distinct tests. The original 234 source-only receipt is retained as historical evidence, not described as the full suite; the pre-correction complete baseline was 237 per parent, with two new web tests yielding 239.

### Coverage, limits and rollback

Actual router: static owner analytics resolves without UUID/slug capture; missing click history returns HTTP 200 with real gallery; gallery failure remains HTTP 500; absence/auth and no-store retained. Direct handlers verify independent thrown/returned history, invalid/null/undefined counts, privacy and null/malformed gallery rejection. Frontend tests exercise actual picker and delete-button callbacks plus session upload/delete and re-reads with absent metrics; malformed successful gallery payloads remain rejected and real read failures keep writes gated.

Bucket tests cover existing public/private, no stale public cache, missing creation, public/private race winners, returned/thrown creation failure, metadata read failure before/after creation, safe diagnostics, logo/cover reuse and bounded retry. Router tests verify readiness before upload and before tombstone/remove, no writes on private/error metadata, ownership before buffering, five-slot capacity, compensation and tombstone recovery.

Two uncommitted behavior-plus-tests units retain the rollback boundaries in the work-unit table above. Scoped tracked source/test diff versus HEAD currently includes prior dirty work: 306 insertions + 106 deletions across nine tracked files before this final documentation update; new diagnostic/test files and this tracker are additional. This exceeds the advisory review budget and is not a session-only count. Nothing was compressed or omitted to meet 400 lines. No staging/commits or unrelated source rewrites.

Known local coupling and readiness defects are corrected. The deployed HTTP 500's exact originating error/stage remains unknown. No real Supabase bucket was queried/created/reconfigured, no public object was probed, no SQL executed, no credentials/environment values inspected and no browser automation performed. Callback/static/session plus injected HTTP proofs are not mounted-browser or deployment certification. Existing unrelated detail/upload diagnostic output in the engagement suite was left intact.

## Manual SQL delivery and Storage appendix: preparation only

Status: GLU-SQL-01 prepared; SQL/source edits are blocked until the parent reads this full tracker and updated full mirror #240 and explicitly authorizes the writer.

Follow-up authorization received: the parent confirmed the complete updated tracker/mirror read and authorized GLU-SQL-02/03 for the exact appendix, narrow guide reconciliation and offline checks only. No database execution or remote operation is authorized. The preparation status and NOT APPLIED heading below describe the earlier handoff; final receipts will record the local implementation.

- [x] GLU-SQL-01 — Read both required absolute-path skills, current tracker/full mirror, all 96 lines of `apps/api/sql/0002_whatsapp_gallery.sql`, and its operational guide. Resolve Git root, confirm existing CodeGraph, and consult CodeGraph before gallery/Storage source inspection. Consult Context7 official Supabase documentation before proposing Storage SQL.
- [ ] GLU-SQL-02 — After the parent's full read and follow-up authorization only, append the exact block below at the end of 0002. Preserve every existing SQL line and all unrelated dirty work. Reconcile the operational guide's outdated bucket/readiness/logging claims narrowly if authorized.
- [ ] GLU-SQL-03 — Perform offline appendix/static fixture checks, confirm the original 96-line prefix is unchanged, inspect the scoped diff and run `git diff --check`. Return the COMPLETE final SQL, exact receipts and deployment limitations; mirror the full tracker.

### Verified contract and security decision

`business.gallery.ts:6,85-92` imports `BUCKET_NAME` and `ensurePublicBusinessBucket`, obtains the admin client, verifies readiness and uploads through that bucket. `storage.service.ts:19` declares exactly `business-assets`; logo/cover use the same admin Storage boundary. The current readiness helper creates a missing public bucket and rejects an existing private one without conversion.

The current 0002 contains metadata tables, RLS and service-role table/RPC grants but no Storage bucket/policies. Its direct browser table/function privileges remain revoked. This is not evidence that the deployed schema or bucket is missing: the translated feature error covers several error categories, and owner loading GETs do not access Storage.

The proposed appendix creates only a missing public bucket. An existing bucket must match both ID/name and already be public; a private/mismatched bucket raises an explicit exception and requires a separate operator decision. No `UPDATE ... public = true`, browser write/delete policy, broad authenticated permission, existing-policy replacement or unrelated migration edit is permitted.

Public asset download is provided by the public bucket flag, not an extra SELECT policy. A bucket-wide SELECT policy would additionally expose listing and is intentionally omitted. Writes remain service-role backend operations after application ownership checks; Supabase documents that service keys bypass RLS, so adding service-role write policies would be redundant and would not enforce ownership. No new Storage policies are proposed. Existing policies are not modified or certified; an authorized operator must inspect effective browser access separately.

### Exact proposed EOF appendix — NOT APPLIED

```sql
-- Public assets are downloaded through public Storage URLs.
-- Writes use the server-only service role after API ownership checks.
-- No browser SELECT/list or write policies are added.
begin;

do $business_assets_bucket$
declare
  bucket_name text;
  bucket_public boolean;
begin
  insert into storage.buckets (id, name, public)
    values ('business-assets', 'business-assets', true)
    on conflict (id) do nothing;

  select name, public into bucket_name, bucket_public
    from storage.buckets
    where id = 'business-assets'
    for update;

  if not found
    or bucket_name is distinct from 'business-assets'
    or bucket_public is distinct from true then
    raise exception 'Storage bucket business-assets must already be public with matching id/name; review its configuration manually';
  end if;
end;
$business_assets_bucket$;

commit;
```

The appendix is independently repeatable for the intended existing public bucket, but the original migration is NOT idempotent. Apply the full migration only once after inspecting destination state and verifying 0001; never advise a blind full rerun. The appendix has its own transaction because it is appended after the original `commit`; if it fails, the earlier metadata transaction may already have committed. Recover by inspecting state, not replaying the full file.

### Evidence, verification plan and rollback

Context7 resolved `/supabase/supabase` and returned primary Supabase documentation for SQL bucket creation, public-URL policy bypass, and service-key RLS bypass:

- https://supabase.com/docs/guides/storage/buckets/creating-buckets
- https://supabase.com/docs/guides/storage/security/access-control
- https://supabase.com/docs/guides/storage/uploads/faq

Preparation verification: read all 96 SQL lines; no SQL/source/guide changes, migrations, database calls, credentials/environment inspection, installs, services or remote execution. Existing dirty work was inventoried with `git status --short`. TDD remains off; no SQL runtime or deployed-state certification is claimed.

After authorization, use local PowerShell `Get-Content`/`Compare-Object` plus `git diff -- apps/api/sql/0002_whatsapp_gallery.sql apps/api/sql/0002_whatsapp_gallery.md` and `git diff --check`. Offline fixtures must distinguish missing, matching-public, existing-private and mismatched-name states, and statically reject public conversion, broad browser policies or mutation of existing policies. These are model/static checks, not execution against PostgreSQL or Supabase. No installs, server processes, DB connections or migration commands are authorized.

Work unit: Storage bootstrap appendix plus narrowly reconciled operational guidance and its verification evidence, only after the parent approval gate. Rollback before application: remove only the appended block and corresponding new guide hunks. After any manual application, do not automatically drop the shared bucket or existing objects/policies; a separate authorized state-aware recovery is required. Keep existing metadata/RPC grants, gallery ownership/capacity checks and all prior dirty work intact.

## Focused original-error diagnosis correction

Parent authorized this focused writer after reading the existing tracker/mirror. No speculative schema, SQL, grants, cache reload or remote changes are authorized.

- [x] GLU-DIAG-01 — Verify the misleading migration-required mapping and lost qualified/cache/RPC diagnostics; consult CodeGraph and official PostgREST Context7 evidence.
- [x] GLU-DIAG-02 — Replace false-certain migration advice with bounded error categories; preserve production sanitized prefixes and add development-only `[ownerReadStep]` with fixed route/stage/query and strictly safe original diagnostic fields.
- [x] GLU-DIAG-03 — Add mapping/template/privacy/environment regressions; rerun diagnostics plus injected engagement baseline, Storage, API typecheck and whitespace checks; complete this tracker and full mirror.

One behavior-plus-tests unit: only `business.owner-read.ts`, `featureError` in `business.gallery.ts`, related diagnostic tests and this tracker/full mirror. Rollback only these correction hunks, not earlier gallery/history/auth/Storage work. TDD remains off; ordinary tests required. Required gallery stays HTTP 500, optional history stays HTTP 200, and public responses never include raw diagnostics. Unknown text/rows/credentials/stacks remain redacted even in development. The deployed original error/stage is still unavailable.

### Completed diagnostic correction and receipts

- `featureError` now distinguishes relation (42P01), function (42883), column (42703), permission (42501) and PostgREST function/column/table schema-cache categories (PGRST202/204/205). All retain HTTP 500; unknown codes retain the generic operation message. No category asserts migration 0002 is missing or instructs a rerun. The shared helper also updates public click/gallery failures; three engagement expectations were corrected accordingly.
- `business.owner-read.ts` retains the production sanitized prefixes/object and adds `[ownerReadStep]` only when the existing parsed `env.NODE_ENV` equals `development`, not production or test. No environment values were inspected or emitted. Exact original code/message/details/hint survive only for complete bounded safe templates; expanded coverage includes qualified columns, allowlisted function signatures/argument names, cache search details and safe suggestions. Fields over 240 characters, unknown identifiers, row/value/credential text, control characters and stacks remain redacted; no raw error-object logging.
- Four added diagnostic tests (11 direct-handler tests total) cover mapping, exact safe template preservation, every static stage/query descriptor, development versus production/test, and sentinel redaction. Existing direct-handler and injected HTTP behavior checks remain intact.
- Official Context7 evidence: https://github.com/postgrest/postgrest/blob/main/docs/references/errors.rst and the ColumnNotFound template from `src/library/PostgREST/Error.hs`. A supplementary raw-source fetch returned 404; no implementation relies on that failed fetch. Documentation describes error categories, not this deployment.

Exact emitted query descriptors (no user IDs, filter values, URLs or request data):

| Stage | Query descriptor |
| --- | --- |
| client-init | `getSupabaseDbAdmin (no query)` |
| business, `/businesses/me` | `businesses select *,category:categories(*) where owner_id order created_at desc limit 1 maybeSingle` |
| business, `/businesses/me/analytics` | `businesses select id where owner_id order created_at desc limit 1 maybeSingle` |
| gallery | `business_gallery select id,image_url,caption,display_order where business_id and deleted_at is null order display_order asc,id asc` |
| legacy-views | `businesses select views_count where id maybeSingle` |
| whatsapp-count / missing-count | `whatsapp_clicks select id count exact head where business_id` |

Synthetic safe fixture example only, NOT the deployed original error:

```text
[ownerReadStep] {
  route: '/businesses/me/analytics', stage: 'gallery', code: '42703',
  message: 'column business_gallery.deleted_at does not exist',
  details: null, hint: null,
  query: 'business_gallery select id,image_url,caption,display_order where business_id and deleted_at is null order display_order asc,id asc'
}
```

Final commands/results:

```text
# apps/api
pnpm.cmd exec tsx --test src/modules/business/business.analytics.test.ts src/modules/business/business.engagement.test.ts
PASS: 43 tests, 0 failures (11 diagnostics + existing 32 injected HTTP tests; previous baseline39).
pnpm.cmd exec tsx --test src/services/storage.service.test.ts
PASS: 9 tests, 0 failures.
# repository root
pnpm.cmd --filter @plataforma/api typecheck
PASS: exit 0.
git diff --check
PASS: exit 0; existing LF/CRLF conversion warnings only.
```

Intermediate runs: first API run40/43 exposed exactly three obsolete migration-message expectations; updated only those related assertions. First typecheck found one implicit-any test callback; annotated it, then final API/typecheck checks passed. The initial tracker readback used an unsupported PowerShell hex-format helper; replaced it with a basic Node FNV checksum. Preparation full tracker/mirror equality was confirmed at normalized length43576/hash0bcff5d1 before source writes.

Known fixed causes are local false-certain mapping and diagnostic loss, NOT the deployed HTTP500 origin. Required gallery500/optional history200, owner/auth/no-store, upload/compensation/tombstones and Storage9 remain verified. No SQL/source schema changes, installs, commits, native review, remote calls, live Supabase checks or credential inspection. Pre-existing detail/upload diagnostics were not broadened or rewritten. Runtime proof is injected ephemeral localhost HTTP, not deployment/browser certification.

`skill_resolution`: exact requested absolute-path work-unit-commits and cognitive-doc-design files read first and applied; one cohesive uncommitted correction with tests, rollback boundary and concise outcome-first evidence. Existing larger dirty work and historical SQL task states are preserved. Full mirror #240 is updated with this entire tracker, not only this amendment.
