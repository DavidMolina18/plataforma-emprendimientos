# Business location picker and exact modality persistence

Status: T1-T4 complete within the offline boundary; browser/deployment gaps remain. SQL **PREPARED, NOT APPLIED**.

Full mirror: Engram project `desarrollo`, observation #81, topic `odd/business-location-picker/tasks`. This entire document is mirrored and both copies read at each checkpoint. The parent already read the original matching preparation copies; this implementation read them again before editing.

## Boundary and baseline

- Root: `C:/Users/Usuario/Downloads/Desarrollo/plataforma-emprendimientos`. One writer; local source/dependency changes authorized. No SDD, staging, commits, RDD initiation, secrets, real clients, live integration script, remote inspection or SQL execution. Parent handles final review boundary.
- Allowed: web, shared, API/prepared SQL, root lockfile, adjacent tests and this document/mirror. English technical artifacts; existing UI uses neutral Spanish.
- Implementation baseline: `git status --short` showed only `?? odd/tasks/business-location-picker.md`; all source clean. CodeGraph explicitly reported this checkout unindexed; targeted reads used, no index mutation.
- Skills loaded first from `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` and `cognitive-doc-design/SKILL.md` (paths-injected).
- Ordinary functional checks, not mandatory RED-first. Roughly 400 authored lines/task is advisory, never a reason to omit tests or compress code.

## Contract and acceptance criteria

- Exact future explicit modality is PHYSICAL/HYBRID/ONLINE, persisted verbatim. Create omission defaults PHYSICAL; PATCH omission preserves stored modality; invalid/null rejected. Never infer an already stored mode from geometry, address or zones. Owner read Zod parser must retain spatial fields, not just TS types.
- Prepared 0003 migration adds text modality, backfills only NULL: geometry+zones HYBRID, geometry PHYSICAL, zones ONLINE, neither PHYSICAL; then CHECK/default/NOT NULL. Preserve valid existing values on rerun; fail on unexpected explicit values. This is heuristic legacy inference, NOT recovered historical exactness. Assumes existing geometry and text-array zones. Deploy migration before API; dropping the column loses choices.
- Preserve existing backend omitted/incomplete-coordinate geometry clearing and omitted PATCH zones default `[]`. Longitude-first WKT, zero valid, range validation and explicit request ONLINE null geometry stay intact. UI always sends complete spatial tuple: ONLINE null coordinates/address plus zones; PHYSICAL no active zones; HYBRID both. General EditBusinessModal also sends the complete stored tuple on unrelated PATCH.
- Preserve owner predicates, moderation, slug retry, gallery, analytics, auth-session guards and the six-argument public bounds RPC; no unnecessary RPC SQL edits or invented multi-business endpoint.
- LocationPicker: client-only, dark bg-carbon/border-slateVeil, Carto dark style `https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json`, visible attribution, fallback [-75.5812,6.2442], zoom 13, no fabricated selection. Photon 400ms debounce `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lat=6.2442&lon=-75.5812`; accessible loading/empty/error/suggestions; result flyTo and emit latitude/longitude/address. Custom draggable cyan #33ddff pulsing HTML marker supports keyboard; map click and drag emit same controlled contract. Respect reduced motion. External/preloaded updates do not recreate map or callback-loop. Abort/invalidate stale fetches; cleanup timers/map.remove/listeners/marker/resize, including canceled async imports; map failure UX and modal resize.
- DeliveryZonesSelector: Medellín, Envigado, Itagüí, Bello, Sabaneta, La Estrella, Rionegro, Envíos Nacionales; preserve unknown zones, trim/dedup, reject empty, accessible custom add/removal.
- Creation: three exact modes, map PHYSICAL/HYBRID and zones ONLINE/HYBRID; retain uploads/category/contact/submission UX, no zones encoded in address.
- Dashboard: `Editar ubicación` on each actually rendered owned business, selected-ID authenticated PATCH, exact persisted prefill including HYBRID+empty zones; cancel/reopen reset, confirmed-success-only update, retain state on failure, double-submit and stale business/session guards. Cinematic dialog: label, focus trap/restoration, Escape/backdrop/close, scroll restoration, reduced motion, map resize/unmount on close/session change.

## T1 — Persist modality at owner API boundary

State: complete, offline verification only.

- [x] Shared schema and Row/Insert/Update contract, create default and PATCH omission preservation.
- [x] POST and both owner PATCH paths persist explicit mode; owner reads return stored value.
- [x] Prepared `apps/api/sql/0003_business_modality.sql` and companion markdown; never executed.
- [x] Extended existing spatial fake-DB/loopback test with actual insert/update/read roundtrips for all modes, omission, invalid/null, preserving zero/ONLINE/ownership/RPC regressions.
- [x] Shared build, combined API tests (42/42), shared/API typechecks: all exit 0.

Receipt: exact commands below (1, 2, 6, 7). No failures. Existing API baseline 41 increased to 42 tests; fake insert now retains rows for owner-read assertions. Diff size recorded at T4. Runtime boundary: fake Auth/DB installed before routes, real loopback HTTP; no Supabase clients. Rollback: modality schema/type/controller/test hunks and prepared 0003 only, retaining delivered spatial behavior.

## T2 — Controlled map and delivery selectors

State: complete, mocked lifecycle verification; depends on T1.

- [x] Registry-only authorized `pnpm.cmd --filter @plataforma/web add maplibre-gl`; installed 6.17.0, ESM import export and bundled `dist/maplibre-gl.d.ts`; only web manifest/root lockfile changed. Official Context7 CSS/v6/custom-marker docs consulted; root CSS import, no separate @types.
- [x] Implement reusable controlled LocationPicker and DeliveryZonesSelector with the acceptance criteria above.
- [x] Add `location-picker.test.ts` and `delivery-zones-selector.test.ts`: executable production lifecycle/state helpers, mocked map/fetch/timers, debounce/stale/abort/click/drag/search/preload/external/disposal; no live providers.

Receipt: install exit 0 (+25 packages). `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/location-picker.test.ts ../web/src/components/delivery-zones-selector.test.ts` passed 6/6, exit 0, twice. Web typecheck initially failed: v6 `Marker.on` returns Subscription, not Marker; fixed non-chained registration, reran typecheck exit 0 and tests 6/6. Bundled types enforce actual adapter APIs. Browser/DOM/WebGL remain unverified. Diff size recorded at T4.

Rollback: selectors/helpers/tests, web dependency/CSS and lockfile delta; preserve T1. Mocked Node checks are not DOM/WebGL proof.

## T3 — Creation and per-business location editor

State: complete, offline verification only; depends on T1/T2.

- [x] Web base types, payloads, actual owner response Zod parser preserve modality/nullable coordinates/zones; legacy missing mode PHYSICAL/zones []; explicit invalid values rejected.
- [x] Three-mode NewBusinessForm and complete payload; existing general editor preserves stored complete spatial tuple.
- [x] Reusable `EditBusinessLocationModal.tsx` and dashboard selected-ID PATCH, exact prefill/reset/session guards and accessible cinematic behavior above.
- [x] `business-location.integration.test.ts`: three create tuples, online clearing, parser/defaults/invalid values, HYBRID+empty exactness, reopen/reset, ID/header/body, success and 400/401/404/500/transport/stale-session behavior.
- [x] Full explicit API/web tests and all three typechecks after shared build.

Receipt: resumed interrupted source without reverting T1/T2 or replacing user changes. Commands 1-8 below: shared build exit 0; API 42/42; existing web 37/37; location suites 13/13 (7 integration + 6 selector/lifecycle); admin/auth 34/34; shared/API tsc exit 0. Web tsc initially failed TS2345: Node's empty-array assertion narrowed a mutable Business[] to never[]; changed those assertions to length checks and reran web tsc exit 0. Final complete rerun follows in T4. The existing admin fixture expectation now includes parser-provided legacy defaults. No runtime provider traffic.

Rollback: creation/dashboard/editor/API-client/parser/type/test hunks; preserve independent T1/T2. Fake-fetch integration is not browser proof.

## T4 — Offline verification and handoff

State: complete within the offline boundary; depends on T1-T3.

- [x] Final scope/status/diff review against baseline, per-task/aggregate size, dependency version/types and PREPARED-only SQL.
- [x] Run commands below separately in order, foreground; record counts/exits, failures/fixes/reruns. All extra tests named explicitly; no PowerShell wildcard assumptions.
- [x] Verify modality/legacy uncertainty, parser/zones, complete tuples, ID ownership, async disposal and RPC/regression preservation.
- [x] Tracked and every new-file whitespace check, full document/mirror readback and honest handoff to parent.

Compatibility boundary verified by an additional loopback test: PATCH with omitted modality retains stored ONLINE, but supplied coordinate pairs still create geometry because the delivered spatial mapper uses request modality only. No implicit stored-mode enforcement was added. The new UI always supplies explicit modality and a coherent tuple. Direct API callers must do the same; changing that legacy geometry contract is a separate decision. API tests are now 43, not the earlier T1 checkpoint's 42.

Browser/manual gaps until exercised: real WebGL/Carto/attribution, Photon/CORS, drag/click/search visuals, animation/resize/focus/keyboard/mobile and repeated cleanup. Try browser harness only if already installed and all network mockable, no heavyweight installs. No unverified Next production build.
Deployment gaps: actual migration/backfill/constraints/defaults, PostGIS, RPC public projection, RLS/grants. No remote authorization; do not probe. Rollback: receipts only; behavior rollback follows T1-T3.

## Exact verification commands

Run from application root. Check output parents before build/install (`Test-Path -LiteralPath "packages/shared"`, `"apps/web"`, `"apps/api"` as applicable). Shared build MUST precede tests/typechecks.

```powershell
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.spatial.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/AuthControlsTransition.test.ts ../web/src/components/AuthLoading.test.ts ../web/src/components/NewBusinessForm.category.test.ts ../web/src/components/logout-navigation.test.ts ../web/src/components/owner-gallery.test.ts ../web/src/components/product-gallery.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/location-picker.test.ts ../web/src/components/delivery-zones-selector.test.ts ../web/src/components/business-location.integration.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/admin/moderation.test.ts ../web/src/context/auth-operations.test.ts
pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
git status --short
git diff --stat
```

For EACH new untracked file: `git diff --no-index --check -- NUL <exact-relative-path>`; inspect whitespace diagnostics, difference exit 1 alone is not a whitespace failure. Do not run nonexistent tests, live endpoint scripts or provider fetches. Final command receipt and scoped statistics follow.

## Final offline receipt

- Commands 1-8 above rerun separately, foreground, after final source/test edits: shared build 0; API 43/43 exit 0; existing web 37/37 exit 0; location 13/13 exit 0; admin/auth 34/34 exit 0; shared/API/web tsc each exit 0. Total: 127 passing, zero failed/skipped/canceled tests.
- `git diff --check`: exit 0. Each of all 13 untracked files checked using the exact NUL command (enumerated by `git ls-files --others --exclude-standard`): exit 1 for file differences only, no whitespace diagnostics. LF-to-CRLF warnings are not whitespace failures. Final document checked again after receipt edits.
- `git status --short`: 14 modified + 13 untracked files, nothing staged. `git diff --stat`: 307 insertions, 150 deletions in 14 tracked files. New source/SQL/companion docs: 806 lines, plus this task document. No unrelated tracked paths or executed SQL; no commits.
- Per-unit authored additions+deletions, excluding this T4 document: T1 94; T2 454 plus 177 generated lockfile lines; T3 538. Aggregate 1,086 authored + 177 generated = 1,263 lines excluding this document. T2/T3 exceed the advisory 400-line budget; preserved cohesive behavior/tests rather than compressing or dropping coverage.
- Installed metadata: MapLibre 6.17.0, bundled `dist/maplibre-gl.d.ts` exists, ESM entry `dist/maplibre-gl.mjs`; no separate @types. Diagnostic CommonJS `require.resolve('maplibre-gl')` failed ERR_PACKAGE_PATH_NOT_EXPORTED (ESM-only export); corrected ESM `import.meta.resolve` diagnostic exited 0, types existence True. No source workaround needed.
- Browser harness lookup: @playwright/test, playwright, puppeteer, jsdom and react-test-renderer are not locally installed/resolvable from web. No heavy test dependencies installed. No DOM/WebGL/browser claim, live Photon/Carto request, production Next build or remote probe.
- Resumed-run repaired failure: web tsc TS2345 in integration assertions, fixed and full final suite rerun green. Earlier T2 Marker subscription issue remains documented above. No outstanding required command failures.
- Full document and Engram #81 mirror updated/read back at T3 and T4. Parent owns subsequent review/freeze/RDD boundary. Migration path: `apps/api/sql/0003_business_modality.sql`, **PREPARED, NOT APPLIED**; companion markdown explains rollout/rollback and uncertain legacy inference.
