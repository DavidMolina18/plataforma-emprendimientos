# Business spatial persistence and public map

Status: T1, T2 and T3 implemented and locally verified, 2026-11-12. This receipt is not deployed PostGIS/RLS certification. Parent review remains pending.

Relative locator: `odd/tasks/business-postgis-map.md` (application root).
Mirror locator: Engram project `desarrollo`, topic `odd/business-postgis-map/tasks`, observation #74. Store this entire document, not a summary.

## Objective and authorization

Implement three stable work units: shared spatial validation and owner persistence (T1), public bounds RPC (T2), and final offline regression verification (T3). Local source changes/builds/tests/documentation are already authorized; no additional human authorization is required for these units.

- Root: `C:/Users/Usuario/Downloads/Desarrollo/plataforma-emprendimientos`.
- Scope: `packages/shared`, `apps/api`, adjacent offline tests, and this document/full mirror only. No web edits, SQL migrations, dependency changes, installs, secrets inspection, remote operations, commits, pushes, or PRs.
- Preserve all initial dirty/untracked work, especially controller/routes/types engagement/gallery additions and web/SQL files. Do not reset, stage, overwrite, or remove it.
- Spatial deployment is user-reported, not independently verified. No schema inspection, remote type generation, SQL execution, or invented migration.
- Approximately 400 authored changed lines per task is advisory: report overages honestly; never omit tests or compress code. Parent handles the final review boundary; do not run review lifecycle operations.

## Baseline and method

- Captured initial `git status --short`, `git diff --stat`, and complete tracked API/shared diff before source edits. Initial tracked diff: 9 files, 218 additions/53 deletions. Existing untracked engagement/gallery source/tests and task documents were read, not replaced.
- Shared exports runtime/types from `dist`; build shared before tests/typechecks. Existing create schema alone had no spatial fields; DB types already had nullable latitude/longitude. Extend these locally, preserving gallery/click contracts.
- Existing `/me` GET/PATCH resolve session owner; no owner ID PATCH or map route existed. Public slug details enforce APPROVED and increment views; preserve moderation, engagement, gallery, upload, slug probing/retry and field mappings.
- Validation replaces parsed body and merges query/params: consume only validated map fields explicitly. Never spread raw request bodies into writes.
- CodeGraph reported no application index; targeted local reads were used, without tooling initialization/configuration changes.
- TDD resolution: ordinary functional/regression checks, sourced from `odd/tasks/whatsapp-analytics-product-gallery.md` line 23. No enabled TDD mode, mandatory RED-first claim, SDD initialization, or SDD artifacts.
- Offline boundary: replace Supabase module before importing routes, fake Auth/DB, controlled Express HTTP on `127.0.0.1`. No real clients, credentials, DB, browser, or `apps/api/src/scripts/test-endpoints.ts` integration harness.
- Skill resolution: `paths-injected`; read `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` and `C:/Users/Usuario/.config/opencode/skills/cognitive-doc-design/SKILL.md` before artifacts. Artifacts use neutral English. Official Context7 Zod v4 docs confirmed finite-number validation and partial/extend/default APIs.

## Required shared and persistence contracts

- Create and update accept optional nullable numeric latitude `[-90,90]` and longitude `[-180,180]`, inclusive; zero is valid. Reject NaN/Infinity/out-of-range/nonnumeric bodies; coercion is for query bounds only.
- `deliveryZones`: optional string array defaulting to `[]` on BOTH create and PATCH, including unrelated PATCH. Reject null/nonarrays/nonstring elements; no invented zone format/geometry constraints.
- `modality`: optional payload-only `PHYSICAL | HYBRID | ONLINE`; do not require it, infer it from address, or add/write a DB modality column.
- Export create/update schemas and inferred inputs, plus shared Business response type. Ordinary update fields remain optional; explicitly preserve deliveryZones default after partial construction.
- Extend DB businesses Row/Insert/Update with location and delivery_zones while retaining existing coordinates and gallery/click types. Input is camelCase, storage/response snake_case. Geometry output representation is unspecified; do not invent one or edit web-local Business types.
- Every mutation maps `POINT(longitude latitude)` only if both validated coordinates are numeric and modality is not ONLINE. ONLINE, missing/null/both-null/incomplete pairs always write location null, EVEN unrelated PATCH. Never merge old coordinates to reconstruct location. Keep supplied coordinate values/nulls, including zero; always write received/defaulted delivery_zones.
- Editable payloads cannot set owner/status/counters/slug/location/storage-column fields. Preserve PENDING creation, session owner, unique slug allocation/retry and category/image mappings.

## Required owner and map contracts

All paths are relative to `/api/v1/businesses`.

- Authenticated PATCH `/:id`: UUID params and shared body validation; actual UPDATE must constrain BOTH id and session owner_id. ADMIN alone is not ownership. Return 200 `{ success: true, data }`; 401 unauthenticated, 400 invalid, identical 404 for unknown/not-owned, and ordinary errors for DB failures.
- Preserve GET/PATCH `/me`, their envelope and owner filter; validate/map PATCH identically. Keep `/me` before `/:id`; do not redesign existing multi-business selection/update behavior.
- Public GET `/map` BEFORE `/:slug`. Invalid queries fail before RPC/detail/gallery/view effects; preserve slug and `/me` precedence.
- Require scalar coerced numeric minLng/minLat/maxLng/maxLat: finite, nonblank, longitudes `[-180,180]`, latitudes `[-90,90]`, minima <= maxima. Equal endpoints allowed. Reject missing, malformed, repeated/array/object bounds and inverted boxes; no swapping/antimeridian split.
- Optional categoryId UUID: empty string normalized to omission consistently with list. Optional search string: empty/whitespace normalized to omission. Reject repeated/structured filters and invalid nonempty UUIDs. No new pagination/client-selected SQL/RPC names.
- Call EXACTLY `get_businesses_in_bounds` with `{ min_lng, min_lat, max_lng, max_lat, p_category_id, p_search }`: validated numeric bounds and string-or-null filters.
- Successful RPC: 200 `{ success: true, data: data ?? [] }`. Preserve RPC/unavailable-function failures as errors; no fake success or table-scan fallback.
- Public map data only: no owner/profile/email/analytics join. Type supplied arguments and known lat/lng result fields without inventing undocumented columns. Deployed RPC public/APPROVED projection, availability, grants/RLS and geometry are unverified deployment prerequisites, not proven by mocks.

## T1 — Shared contracts and owner-safe spatial persistence

State: locally passed. Existing authorization satisfied.

- [x] Implement/export spatial schemas, explicit PATCH zones default, inferred inputs, Business/database spatial contracts; preserve previous dirty work.
- [x] Map coordinates/WKT/zones on create and owner-safe PATCH `/:id` and `/me`; preserve owner filtering and `/me` routing.
- [x] Test inclusive limits, zero, invalid/out-of-range/nonfinite/nonnumeric values, omission/null/incomplete pairs, ONLINE, all/invalid modalities, array defaults/validation, WKT order and all three mutation mappings.
- [x] Test 401/400, owner success, other owner/ADMIN denial, missing ID, DB errors, actual UPDATE predicates, protected field injection, unrelated PATCH clearing/zones replacement, `/me`, PENDING/session owner, slug probing/retry.
- [x] Shared build, combined API tests, shared/API typechecks passed: build exit 0; tests 33 passed/0 failed/0 skipped, exit 0; both typechecks exit 0. No RED-first cycle claimed.

Runtime: controlled loopback fake Auth/DB requests assert actual payloads and predicates; no real PostGIS serialization certified.
Rollback: only authored spatial schema/types/mappings, ID PATCH wiring and matching tests; preserve engagement/gallery and existing `/me` semantics, never reset whole files.

## T2 — Validated public bounds RPC endpoint

State: locally passed. Dependency: T1 satisfied. T1 document and full mirror were updated and read back before T2.

- [x] Implement query validation, exact six-argument RPC, typed contract, public route before slug.
- [x] Test numeric coercion, full-world/equal bounds, present/absent/empty filters, successful data/empty/null, RPC/unavailable-function/transport failures.
- [x] Test every missing/blank/nonfinite/out-of-range/malformed/repeated/structured bound, inverted axes, invalid/structured/repeated filters; assert no RPC on invalid input.
- [x] Test route collisions: no slug map, view increments, gallery/detail queries; map public, `/me` and actual slug still work. Assert exact RPC name/keys/values.
- [x] Keep result contract honest and record deployed public projection/APPROVED gating as unverified. Only known lat/lng result fields are typed; no undocumented columns or joins added.
- [x] Shared build exit 0; combined tests 40 passed/0 failed/0 skipped, exit 0. Shared typecheck exit 0. Initial API typecheck failed (exit 1, TS2339 in test after assert.deepEqual narrowed mutable calls to never[]); replaced empty-array assertions with length checks. Shared/API typechecks reran exit 0 and combined tests reran 40/40, exit 0.

Runtime: controlled loopback recorded fake RPC calls/results/errors, not a browser/live service.
Rollback: authored map query/handler/route/RPC typing and map tests only; preserve T1 and existing features.

## T3 — Offline regression and final receipt

State: locally passed. Dependencies: T1 and T2 satisfied; their document/full mirror checkpoints were updated and read back before continuing.

- [x] Compare final diff with initial dirty baseline; no writer operations changed unrelated/web/SQL/dependency files. Tracked web numstats match baseline; initial engagement/gallery diff remains present. No modality DB column, secrets/live calls/integration harness/review lifecycle operations.
- [x] Execute all exact commands below in order using installed dependencies. Final build/tests/typechecks exit 0; no unresolved failure or blocker. No installs or remote bypass.
- [x] Review defaults, zero/null/incomplete/ONLINE mapping, WKT, atomic ownership predicates, route precedence, exact RPC and errors against source plus executed tests. Added explicit /me zone replacement/protected-field regression and no-business-call assertions for 401.
- [x] Report authored additions/deletions separately from baseline and rollback boundaries below; no fabricated commit evidence.
- [x] Update full document and full Engram mirror and request full readback at this checkpoint; deployment-only checks remain pending.

Runtime: combined API tests run controlled loopback HTTP. Live DB/browser remains unauthorized/pending, not passed or silently N/A.
Rollback: authored verification/documentation receipts only; use T1/T2 boundaries for behavior removal.

### Scope and size receipt

- Final tracked diff: 11 files, 343 additions/77 deletions, INCLUDING original 218 additions/53 deletions. Authored tracked delta: 125 additions/24 deletions. New spatial tests: 401 additions. Authored source/test aggregate: 526 additions/24 deletions (550 changed lines), not the entire dirty tree.
- Source/test tasks remain stable: T1 persistence/contracts plus tests, T2 map plus tests, T3 focused regression strengthening and receipts. Aggregate exceeds 400, not a reason to omit tests or create artificial tasks. Full task-document consolidation from the original 148-line preparation receipt is additional authored documentation work; conservatively treat T1 with that rewrite as over the advisory budget. Intermediate edit churn is not represented as an exact per-task snapshot count.
- Only authored files: shared business schema, types/index, types/supabase; API business controller, routes, validation, new business.spatial.test.ts; this task document. Shared dist was rebuilt locally and is not a tracked change. No source normalizer was invoked; all source/test edits preceded the final command sequence. Only verification receipt documentation changed afterward, followed by whitespace rechecks.
- Rollback must remove authored hunks only, never whole dirty files: T1 schema/type/persistence/ID route and tests; T2 map schema/handler/route/RPC type and tests; T3 added regression assertions/receipt. Existing gallery/analytics/web/SQL work is outside rollback.

## Exact offline verification commands

Run from application root using installed dependencies, separate foreground PowerShell commands. Verify shared output parent before build. Final mutating normalizers precede final checks. Build must pass before consumers.

| Order | Exact command | Final observed result |
| --- | --- | --- |
| 1 | `pnpm.cmd --filter @plataforma/shared build` | Exit 0; parent `packages/shared` verified with Test-Path = True first. |
| 2 | `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.spatial.test.ts` | Exit 0; 41 passed, 0 failed/cancelled/skipped/todo. Includes 17 spatial/schema/route tests and 24 existing regression tests. Gallery compensation warnings are expected negative-path fixtures. |
| 3 | `pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false` | Exit 0; no diagnostics. |
| 4 | `pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false` | Exit 0; no diagnostics. Earlier T2 test-only TS2339 was fixed and rerun. |
| 5 | `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | Exit 0; no diagnostics or web edits. |
| 6 | `git diff --check` | Exit 0; no whitespace errors, existing LF/CRLF conversion warnings only. |

Inspect status/stat before/after. Supplement tracked whitespace check for each new authored untracked file with `git diff --no-index --check -- NUL <relative-file-path>`; difference exit 1 alone is not whitespace failure. No API/web production build, installs, external integration checks, or real test-endpoints harness.

Supplementary observed whitespace checks: new spatial test and task document each returned difference exit 1, with no whitespace diagnostics (LF/CRLF notices only). Full document/mirror readbacks were completed at T1 and T2; final full readback accompanies this receipt.

## Acceptance and remaining gaps

- [x] Preparation and baseline captured; temporary preparation-only authorization wording corrected to ongoing authorized implementation.
- [x] T1 local acceptance and focused evidence above.
- [x] T2 local acceptance and focused evidence.
- [x] T3 complete offline checks and scope/size/rollback receipt; full document/mirror updated for final readback.
- [ ] Separately authorized deployment evidence: PostGIS serialization/constraints, delivery_zones compatibility, exact RPC result projection, APPROVED visibility, grants/RLS and bounding-box behavior. User-reported deployment is not verification.

Next: parent final review boundary; separately authorized deployment validation remains pending. No approval/commit is claimed.
