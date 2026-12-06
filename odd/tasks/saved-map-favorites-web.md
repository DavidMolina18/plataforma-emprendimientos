# Saved businesses and map navigation — web preparation

Status: WEB-SAVE-01 through WEB-SAVE-05 locally complete; original-contract public API correction locally verified. Parent-owned native review remains unavailable/pending; the prior frozen web candidate is superseded, not approved.
Local locator: `odd/tasks/saved-map-favorites-web.md`.
Full mirror: project `plataforma-emprendimientos`, topic `odd/saved-map-favorites-web/tasks`.
Task count: **5**, stable IDs **WEB-SAVE-01** through **WEB-SAVE-05**.

## Objective, problem, and why

Let authenticated visitors save businesses consistently across catalog cards, map previews, and public profiles, then discover saved results in either grid or map view. Add safe external directions for eligible businesses. A shared user-scoped state owner is necessary to avoid inconsistent buttons, stale account data, and optimistic updates being overwritten by delayed reads.

## Quick path and authorization gate

1. Parent reads this complete local document AND the full Engram observation, not a search preview.
2. Parent reconciles both copies and authorizes one writer to implement sequential work units under `apps/web`.
3. Use the original user's exact directions templates recorded below; parent resolved the delegated-prompt omission.
4. Keep tests with each behavior; update this document and its FULL mirror with observed receipts and read both back at each handoff.

Implementation is now authorized under `apps/web`; preparation itself ran no implementation tests or typechecks.

## Scope and constraints

- Preparation writes: this tracker only, plus Engram bookkeeping/full mirror.
- Future authorized application/test source root: `apps/web` only. Add web-local contracts/controllers/components/tests without changing backend/shared contracts.
- No backend, shared, SQL, configuration, dependencies, lockfiles, environment files, credentials, remote operations, installs, builds, services, live API calls, commits, SDD, or native review commands.
- Existing dirty baseline must remain untouched: `apps/api/src/index.ts`, `apps/api/src/modules/business/business.spatial.test.ts`, `apps/api/src/modules/index.ts`, untracked `apps/api/src/modules/favorites/`, and `odd/tasks/favorites-api.md`.
- Existing backend native review transaction `review-255621c88fa33d24` remains pending and outside this work. Do not restart, consume, certify, or mutate it.
- English technical artifacts/comments/tracker; explicitly requested feature UI uses neutral Spanish.
- Existing Dark Void tokens: canvas, carbon, slateVeil, electricCyan, tealPulse, luminous, mist, deepInk. No theme/config changes needed.
- About 400 authored additions plus deletions per work unit is advisory. Keep readable production code, tests, and evidence together. Report honest overage or one cohesive split; never compress or omit tests.
- An isolated offline test harness is permitted only after implementation authorization. No new dependency or browser tool installation.

## Verified source map

| Area | Current contract and integration consequence |
|---|---|
| Root providers | `apps/web/src/app/layout.tsx:20-23` wraps Navbar and route children in AuthProvider. Place FavoritesProvider inside it, covering both branches. |
| Auth identity | `src/context/AuthContext.tsx:34-42` exposes user, token, isLoading, isAuthenticated, and getLogoutPhase. Session owner must include user ID and token, not token presence alone. |
| Logout lifetime | `src/context/auth-operations.ts:162-185` retains user/token during the 600ms pending phase, then clears them. Read getLogoutPhase at action/completion boundaries; do not mutate during pending logout or change existing logout choreography. |
| Public cards | `src/components/BusinessCard.tsx:26-74` currently has one Link around cover and text. Add cover bookmark as a sibling overlay in a shared wrapper, NOT a button nested in that Link. Admin has a separate BusinessCard; do not alter it. |
| Catalog | `src/components/CatalogExplorer.tsx` owns category, text search, drops, view mode, and nearby discovery. Grid derives dropRows(catalogDiscoveryRows(...)); map receives raw category businesses and nearby state separately. |
| Nearby discovery | `src/components/nearby-discovery.ts:16-18` returns nearby rows directly when active, otherwise local category/search rows. Preserve server membership/distance order and current retry/refetch behavior. |
| Native map | `src/components/map-explorer-map.ts:69-87` owns rawState and applyState; applyState filters drops before publishing GeoJSON and reconciling markers/clusters. Saved membership must enter this pipeline before source publication, not only React markup. |
| Map preview | `src/components/MapExplorer.tsx:102-115` renders a floating React article with sibling history/WhatsApp actions. Add bookmark and directions without disturbing close/focus behavior. Selected row is reconciled against published rows. |
| Online rail | MapExplorer separately derives ONLINE businesses from the catalog at line 40. Saved filtering must also affect this rail and its count; ONLINE still has no directions. |
| Detail | `src/app/emprendimientos/[slug]/page.tsx` is an async server-rendered page, with cover, social/address area and existing client islands. Add small client controls; preserve metadata/notFound/error/gallery/WhatsApp behavior. |
| List transport | `src/lib/api.ts:76-99` passes the main-list response data through as Business[] without a projection; CatalogExplorer category reload does the same. Main-list latitude/longitude/address are not stripped here. |
| Detail transport | `src/lib/api.ts:28-41,102-129` validates detail using publicBusinessSchema derived from moderationBusinessSchema. Canonical latitude/longitude/address survive; modality currently defaults to PHYSICAL when omitted. Do not introduce further invented location values. |
| Styles/tests | `src/app/globals.css` and `tailwind.config.ts` define existing dark/cyan patterns. Existing node:test tests use injected transports/hosts and some react-dom/server markup; those are not browser hydration/keyboard proof. |

Paths beginning `src/` above are relative to `apps/web`.

### Location data flow — preserve real fields

- Main list -> fetchApprovedBusinesses -> CatalogExplorer businesses/category reload -> catalogDiscoveryRows -> BusinessGrid -> public BusinessCard.
- `src/types/business.ts:12-35`: Business already has optional modality, latitude, longitude, address.
- `CatalogBusiness` at lines 38-39 picks only presentation fields and distance; it excludes modality/address/coordinates at the type boundary, even when runtime objects retain them. Extend the web-local Pick with existing optional fields; do not require fabricated data.
- Nearby -> `src/lib/nearby-businesses.ts:13-28`: validates real `lat`/`lng`, optional address, and PHYSICAL/HYBRID modality, then ALREADY derives `latitude: row.lat` and `longitude: row.lng`. Preserve this conversion and add regression fixtures; do not assume it is missing.
- Nearby -> nearbyMapRows at lines 53-61: explicitly maps real lat/lng, address, modality, images/category/distance/drop metadata into MapBusiness. Preserve those fields and ordering.
- Viewport map -> `src/lib/map-businesses.ts:5-24`: flat validated MapBusiness uses real lat/lng, address and modality, not canonical coordinate names. Directions must consume this real shape through a typed adapter/helper.
- Slug detail -> fetchBusinessBySlug -> publicBusinessSchema -> BusinessProfilePage -> new client directions/bookmark controls.
- Validate coordinates as a finite in-range pair; zero is valid. Never use truthiness, a default city, user location, or partial/missing coordinates as the business destination. Use a nonblank real address only when an authorized link template supports it.
- ONLINE always suppresses directions even if stale location data exists. Other modalities need usable coordinates or a real address; missing location means no action. Do not change shared schemas or deployed RPC assumptions.

### Existing favorites API — read-only dependency

Inspected current `apps/api/src/modules/favorites/favorites.controller.ts` and router through CodeGraph:

- GET `/api/v1/favorites` with existing Bearer authentication returns `{ success: true, data: { ids: string[], count: number } }`.
- POST `/api/v1/favorites/:businessId/toggle` returns `{ success: true, data: { business_id: string, is_favorite: boolean } }`.
- The server toggles, not sets a requested boolean. Same-ID concurrent client requests must therefore be deduplicated, not fired twice and reconciled by response arrival order.
- API supplies IDs, not complete saved business records. The saved count is session Set size; filtering intersects existing discovery datasets. Do not invent a saved-business fetch endpoint or show unavailable records as discovered.
- This is an inspected local contract, not a deployment or live-concurrency certification. Preserve the pending backend review.

## Required behavior and race policy

- FavoritesProvider under AuthProvider loads once per active session ownership and exposes favoriteIds as a Set, isFavorite(id), `toggleFavorite(businessId): Promise<void>`, loading/error/pending state, and a usable retry path.
- Reset immediately at identity changes/logout completion; never render previous-account membership during an effect handoff. Abort old work AND guard ignored aborts using session generation/ownership and disposal checks.
- During auth restoration/loading or pending logout, do not start save work. Check current ownership synchronously at mutation entry and again on settlement; unmount/Strict Mode cleanup must not strand a disposed instance on remount.
- Choose the authorized unauthenticated behavior: navigate to `/login` from BookmarkButton, with clear accessible status where appropriate. No unauthenticated request and no fake successful saved state.
- Optimistically flip once per ID. Concurrent invocations for the same ID share/reject as the same pending operation, without a second optimistic flip or request. Disable/show pending across every instance for that ID. Different IDs may run independently.
- A validated matching-business mutation response is authoritative, even if its is_favorite differs from the optimistic assumption. On failure, restore only that ID's prior membership, preserve unrelated successes, and expose a Spanish actionable error.
- Guard delayed list loads/retries against all mutations since that read began, including already-completed mutations. Use per-ID revisions/merge ownership or an equivalent tested strategy; never replace the entire Set with stale read data.
- Catch transport/non-JSON/malformed/mismatched-ID/auth errors without unhandled rejection. Do not retry an uncertain POST automatically: it may already have toggled server state. Provide safe reconciliation/retry feedback without claiming distributed atomicity.
- Loading/error/empty must be distinguishable. Favorites are not persisted in a cross-user client cache. No credentials/env/session discovery.
- BookmarkButton is electric cyan, has a meaningful Spanish accessible label and aria-pressed, visible focus, pending semantics, and preventDefault/stopPropagation. Event suppression does not justify nested interactive Link markup.
- Saved-only filtering composes with category/search/drops/nearby in grid, viewport map, online rail, selected preview and counts. Membership changes apply to native GeoJSON/clustering/markers without requiring map pan or grid/map remount.
- Unsave while saved-only is active removes the row/pin and closes an invalid preview. Clear or disable saved-only appropriately on logout; do not show another user's selection.
- Directions uses the compact dark menu with Google/Waze anchors, `target="_blank"` and `rel="noopener noreferrer"`. Outside activation and Escape close it; focus/expanded/control semantics and keyboard access work without interfering with the map preview's Escape/focus restoration.

## Resolved directions contract

The original user supplied exact links; only the preparation delegation omitted them. Parent recovered and authorized these literal JavaScript interpolation templates. No product gap remains:

- Google coordinates: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
- Google address: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`
- Waze coordinates: `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`
- Waze address: `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`

Directions are required on public cards and map previews only; detail requires a bookmark, not additional directions scope.

## Effective TDD mode and runner

- **TDD: off** (ordinary functional verification, tests still mandatory). Sources: supplied instruction does not enable TDD; root and `apps/web/package.json` have no TDD/test-mode script; inspected local `.atl` contains skill-registry files only; tracked configuration listing and existing `odd/tasks/ephemeral-drops-web.md:20` record no explicit enablement. Presence of tests is NOT enablement.
- Exact installed runner source: `apps/api/package.json:27` provides tsx; `node_modules/.pnpm/node_modules/tsx` exists. Web package has no test script. Existing web tests import node:test and use web tsconfig; observed Node is v24.13.0.
- Reuse the established command pattern `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ...`; this borrows the installed runner only, not API source/harness/credentials.
- Typecheck with incremental output disabled to avoid generated tsbuildinfo writes. Do not build/install missing prerequisites. Record a blocker instead.
- No new library API was proposed or asserted here. Context7 was not needed for mapping existing repository patterns. Future writer must consult it before introducing unfamiliar library APIs or claiming new library behavior.
- `skill_resolution: paths-injected`: exact files read before work: `C:\Users\Usuario\.config\opencode\skills\work-unit-commits\SKILL.md` and `C:\Users\Usuario\.config\opencode\skills\cognitive-doc-design\SKILL.md`.
- CodeGraph used before filesystem exploration; targeted reads filled trimmed sections and a shared “already sent” cache whose omitted source was absent from this subagent context.

## Work units

### WEB-SAVE-01 — Session-safe favorites state and provider

State: locally verified (initial 10 controller tests; final 13; typecheck exit 0).

- [x] Implement web-local transport/controller and FavoritesProvider/useFavorites; mount beneath AuthProvider.
- [x] Test exact envelopes, auth headers, initial empty/nonempty/error reads, pending-ID dedup, authoritative response, rollback, parallel IDs, malformed/mismatched replies and uncertain POST failures.
- [x] Exercise account/token switch, auth loading, pending logout, ignored aborts, disposal/remount, late read versus pending/completed mutations, retries, and no previous-user rendering.
- [x] Record focused test/typecheck results and injected-fetch runtime receipt; no live API.

Expected paths: `src/context/FavoritesContext.tsx`, `src/context/favorites-operations.ts`, `src/context/favorites-operations.test.ts`, optional `src/lib/favorites.ts`, provider-only change in `src/app/layout.tsx`.
Rollback: only these new favorites state/transport files/tests and provider wiring, preserving AuthProvider and logout behavior.

### WEB-SAVE-02 — Accessible bookmarks across public surfaces

State: locally verified (5 bookmark tests, 10 controller regressions; typecheck exit 0).

- [x] Add reusable BookmarkButton with cyan selected/pending/focus states and login redirect.
- [x] Integrate cover overlay, floating map preview and slug detail as sibling interactive controls, never inside a navigation Link.
- [x] Test shared membership/pending/error behavior, default/propagation suppression, labels/pressed state, keyboard activation, and no nested interactive markup; preserve card/history/WhatsApp navigation.
- [x] Record offline component/controller harness evidence separately from unperformed browser checks.

Expected paths: `src/components/BookmarkButton.tsx`, `BookmarkButton.test.tsx`, public `BusinessCard.tsx`, `MapExplorer.tsx`, slug `page.tsx`, matching web tests.
Rollback: bookmark component/tests and bookmark-only public integrations; state owner remains independently testable.

### WEB-SAVE-03 — Real location contracts and safe directions

State: locally verified (19 focused/transport regressions; typecheck exit 0).

- [x] Extend CatalogBusiness Pick with real existing optional location/modality fields; preserve nearby canonical aliases and map lat/lng adapter.
- [x] Add typed destination/link helpers and compact dark directions menu at public card and map preview; no ONLINE directions. Detail remains bookmark-only.
- [x] Test zero/negative/in-range versus invalid/partial/null coordinates, blank/missing address, coordinate precedence, ONLINE exclusion, actual nearby/map/main/detail flow, and exact authorized URL encoding/templates.
- [x] Test safe anchor attributes, outside/Escape close, focus/keyboard semantics and coexistence with map preview dismissal. Keep controls outside Links.

Expected paths: `src/types/business.ts`, `src/lib/business-directions.ts`, `business-directions.test.ts`, `src/components/DirectionsMenu.tsx`, `DirectionsMenu.test.tsx`, public integrations, `src/lib/nearby-businesses.ts` only if a demonstrated preservation gap requires it, and spatial/detail regression tests.
Rollback: directions helpers/menu/tests and directions-only type/presentation deltas; preserve original nearby conversion and favorites behavior.

### WEB-SAVE-04 — Consistent saved-only grid and map discovery

State: locally verified (27 discovery/native-map regressions; typecheck exit 0).

- [x] Add `Mis guardados (count)` with accessible pressed/loading/error states and session-wide Set count.
- [x] Derive the saved intersection for grid, nearby rows, viewport raw results, map source/markers/clusters and online rail; no unsupported server query parameter.
- [x] Update the native map session reactively on membership changes, including completed loads, rollback, unsave and logout, without resetting camera or inventing businesses.
- [x] Test category/search/drops/radius composition, nearby order, inactive filter no-op, zero saved, online rail, stale selection closure, retained markers/clusters and ignored old-session updates.

Expected paths: `src/components/CatalogExplorer.tsx`, `MapExplorer.tsx`, `map-explorer.ts`, `map-explorer-map.ts`, `nearby-discovery.ts` if necessary, web-local filter types/helpers and `saved-discovery.test.ts` plus existing native-map/nearby regressions.
Rollback: saved-only toggle/filter wiring/tests and native-session membership input; preserve original drops, nearby lifecycle and ordinary map behavior.

### WEB-SAVE-05 — Offline verification and reconciled handoff

State: locally complete; offline-only verification, parent review pending.

- [x] Run focused tests, full applicable web regression suite and no-output typecheck; record exact exits/counts, failures/fixes/reruns, runtime harness limits and changed paths.
- [x] Inspect final scope, whitespace, untracked new files, authored size and rollback deltas without touching baseline API work.
- [x] Update local tracker and FULL mirror, read both back, and hand off to parent without native review/commit claims.
- [x] Explicitly distinguish injected controller/host/native-map tests and static markup from actual browser hydration, focus/keyboard, visuals, deployed API and external navigation.

Rollback: receipt/documentation changes only; no independent runtime behavior. Parent owns any subsequent review and browser/live authorization.

## Exact checks to authorize after preparation

Proposed new suite names below must match implementation; if renamed, record the actual exact command before claiming a result. Run from the repository root.

```powershell
# WEB-SAVE-01
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/context/favorites-operations.test.ts
# WEB-SAVE-02
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/BookmarkButton.test.tsx
# WEB-SAVE-03
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-directions.test.ts ../web/src/components/DirectionsMenu.test.tsx ../web/src/lib/spatial-images.test.ts ../web/src/lib/business-detail.test.tsx
# WEB-SAVE-04
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/saved-discovery.test.ts ../web/src/components/map-explorer.test.ts ../web/src/components/map-drops.test.ts ../web/src/components/nearby-discovery.test.ts
# Final: every current web src test plus newly authored tests, using the installed offline runner
$webTests = @(Get-ChildItem apps/web/src -Recurse -File | Where-Object { $_.Name -match '\.test\.tsx?$' } | ForEach-Object { $_.FullName })
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test @webTests
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
git diff --stat -- apps/web odd/tasks/saved-map-favorites-web.md
git status --short
```

For each new untracked authored file, also run `git diff --no-index --check -- NUL <exact-path>` and record actual whitespace diagnostics separately from the expected new-file difference exit. Account for new files in authored line counts; tracked diff --stat alone omits them.

Runtime boundary per behavior unit: injected fetch/controller, deterministic event/host/native-map fakes and static markup where applicable. Browser-only keyboard/focus/hydration/visual and Google/Waze launch verification remain NOT RUN unless separately authorized and performed. Do not claim static HTML or source-text assertions prove interactive behavior.

## Observed implementation receipts

- WEB-SAVE-01: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/context/favorites-operations.test.ts` exited 0: 10 passed, 0 failed/skipped/cancelled/todo. Injected fetch covers dedup, rollback/reconciliation, read revisions, ownership loss and StrictMode-style restart.
- WEB-SAVE-01: `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` exited 0, no diagnostics. No live requests or browser checks.
- WEB-SAVE-01 authored paths: `src/context/favorites-operations.ts`, its test, `FavoritesContext.tsx`, and provider wiring in `src/app/layout.tsx`. Render-time ownership masking prevents previous-account state rendering; live auth getter guards pending logout.
- WEB-SAVE-02: initial focused bookmark run exited 0 (4 tests); after adding the real card-tree assertion, `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/BookmarkButton.test.tsx ../web/src/context/favorites-operations.test.ts` exited 0: 15 passed, 0 failed/skipped/cancelled/todo. Typecheck command above exited 0 after both runs.
- WEB-SAVE-02: reusable BookmarkButton, shared accessible failure/retry notice, sibling cover overlay, map preview and detail integration. Native button handler and real element tree tested offline; actual browser keyboard/hydration not claimed.
- WEB-SAVE-02 refinement: preserve Navbar/route subtree identity across auth changes; use per-identity memoized controllers and mask stale snapshots during render rather than key/remount all descendants. This avoids disrupting existing logout navigation. No auth choreography edits.

- WEB-SAVE-03: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-directions.test.ts ../web/src/components/DirectionsMenu.test.tsx ../web/src/lib/spatial-images.test.ts ../web/src/lib/business-detail.test.tsx` initially exited 1: 17 passed, 2 listener-cleanup harness failures. Replaced capture booleans with shared capture options and used a fresh post-cleanup event; rerun exited 0: 19 passed, 0 failed/skipped/cancelled/todo. Typecheck exited 0 on both runs.
- WEB-SAVE-03: exact original-user URLs, valid zero-coordinate pairs/address fallback, canonical CatalogBusiness fields, authentic map adapter and disclosure menu implemented. Nearby production conversion already correct and unchanged. No detail-directions expansion.
- WEB-SAVE-03 docs lookup: Context7 React useId documentation consulted before new hook use; version 19 not indexed, current official React docs served. Hydration remains unverified. EventTarget dismissal harness exercises capture cancellation and cleanup, not a real browser.

- WEB-SAVE-04: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/saved-discovery.test.ts ../web/src/components/map-explorer.test.ts ../web/src/components/map-drops.test.ts ../web/src/components/nearby-discovery.test.ts` initially exited 1: 26 passed, 1 existing source-shape assertion failed after prop insertion. Retained the existing adjacent props and moved the new prop after them; no existing tests changed. Rerun exited 0: 27 passed, 0 failed/skipped/cancelled/todo.
- WEB-SAVE-04 initial typecheck exited 1 for two test-only never[] narrowing errors after assert.deepEqual(..., []); assert length instead. Rerun of the documented no-incremental typecheck exited 0.
- WEB-SAVE-04: shared saved intersection, session-wide count/toggle/loading status, reactive native setSaved input, online rail and selected-row reconciliation implemented. Injected native host verifies source clustering input, marker retention/removal, unsave selection closure, rollback membership, no extra camera/request reset, current membership on viewport completion and disposal.

- WEB-SAVE-05 initial full 30-file web src run: 201 passed, 1 failed (exit 1). Existing gallery assertion counted every businessId prop, including the drop banner/bookmark, rather than WhatsApp controls. Narrowed only that assertion to WhatsAppButton elements; retained all three required CTA checks.
- WEB-SAVE-05 added production identity/snapshot projection tests and mutation HTTP/non-JSON/envelope failures to the controller suite (now 13 tests). No keyed remount of auth consumers; no auth implementation edits.
- Final full command from the verification block, with Get-ChildItem enumeration of all 30 web src test files, exited 0: **205 passed, 0 failed/skipped/cancelled/todo**. Final no-incremental typecheck and `git diff --check` both exited 0.
- Additional final focused command: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/context/favorites-operations.test.ts ../web/src/components/BookmarkButton.test.tsx ../web/src/lib/business-directions.test.ts ../web/src/components/DirectionsMenu.test.tsx ../web/src/components/saved-discovery.test.ts` exited 0: **29 passed, 0 failed/skipped/cancelled/todo**.
- New-file whitespace checks ran for all 12 new web files and this tracker using `git diff --no-index --check -- NUL <path>`: expected exit 1 for new-file differences, no whitespace diagnostics; only existing Git LF/CRLF-policy warnings. Final tracked diff/status inspected. No configured formatter files or formatter script were found, so no mutating normalizer was invented or run.
- Final source/test scope: 8 tracked web files (60 additions, 15 deletions) plus 12 new web files (1003 lines): **1078 authored web changed lines**; tracker additional. WEB-SAVE-01 controller/provider/tests exceeds the advisory 400-line unit budget after final race coverage; tests/readability were retained, not compressed. No commits created.
- Actual new files: `src/context/FavoritesContext.tsx`, `favorites-operations.ts`, `favorites-operations.test.ts`; `src/components/BookmarkButton.tsx`, `BookmarkButton.test.tsx`, `DirectionsMenu.tsx`, `DirectionsMenu.test.tsx`, `directions-dismissal.ts`, `saved-discovery.test.ts`; `src/lib/business-directions.ts`, `business-directions.test.ts`, `saved-businesses.ts`.
- Actual tracked web deltas: provider wiring in layout, bookmark-only slug detail, public card controls, catalog saved filter, map preview/rail/session integrations, CatalogBusiness optional location Pick, and one scoped gallery assertion. Existing nearby conversion, API/shared/SQL/config/dependencies, all other trackers and backend review transaction untouched.
- Runtime evidence is injected fetch, deterministic controller/event/native-map hosts, real element-tree inspection and server markup. Actual browser hydration/visual/keyboard/focus integration, external Google/Waze launch, deployed favorites/RPC/database behavior and cross-client concurrency remain NOT RUN/uncertified. No services, installs, builds, credentials/env probes, remotes, commits, SDD or native review commands.
- Readback protocol: local changed sections and full Engram #212 were read after each observed work unit; final complete local document/full mirror readback is the delivery checkpoint. `skill_resolution: paths-injected`; both exact requested skills reread before implementation. Context7 version limitation recorded above.

## Interrupted handoff reconciliation

- Resumed writer read both exact skills, the complete local tracker and full mirror #212, and used the available CodeGraph MCP before source exploration. The mirror lagged completed local WEB-SAVE-05 work; valid implementation was preserved without source edits.
- Independent foreground rerun enumerated 30 web src test files: 205 passed, 0 failed/skipped/cancelled/todo, exit 0. The documented five-suite focused command passed 29/29, exit 0. No-incremental typecheck and tracked whitespace check exited 0. All 12 new web files plus this tracker returned expected new-file difference exit 1 without whitespace diagnostics (LF/CRLF-policy warnings only). Recount confirmed 1003 new web lines plus 75 tracked changed lines = 1078 authored web lines.
- Full mirror #212 synchronized to this complete tracker and read back. Parent owns review; browser/live verification remains pending and is not implied by offline checks.

## Original-contract correction — public toggleFavorite

- Parent structural readback identified that `FavoritesValue.toggle(id)` did not match the original required `toggleFavorite(businessId): Promise<void>`. Renamed only the public interface/provider property and BookmarkButton call; `operations.toggle` and the internal activation callback remain implementation details. No compatibility alias was needed.
- CodeGraph preceded edits. Located both context consumers (BookmarkButton and CatalogExplorer), provider wiring and all context/type fixtures under `apps/web`; CatalogExplorer only reads state and needs no change. Added a typed async public-contract fixture in the existing BookmarkButton suite. No new library APIs or dependencies.
- Correction paths: `apps/web/src/context/FavoritesContext.tsx`, `apps/web/src/components/BookmarkButton.tsx`, `apps/web/src/components/BookmarkButton.test.tsx`, and this tracker/full mirror #212. Rollback boundary: these public-name replacements and the one contract test only; controller behavior and prior work remain unchanged.
- `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/context/favorites-operations.test.ts ../web/src/components/BookmarkButton.test.tsx` exited 0: **19 passed, 0 failed/skipped/cancelled/todo**.
- Full regression used the exact Get-ChildItem enumeration and `--test @webTests` command above: **30 files, 206 passed, 0 failed/skipped/cancelled/todo**, exit 0.
- `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` and `git diff --check` both exited 0. Explicit source assertion confirmed the exact public signature and `toggleFavorite: operations.toggle` wiring, with no obsolete public toggle signature. New-file whitespace checks for all three touched web files returned expected difference exit 1, no whitespace diagnostics (LF/CRLF-policy warnings only).
- This is original user-authorized contract compliance, NOT a native reviewer correction. Parent-reported immutable lineage `review-c73b9d1eecd3eca8`, target `sha256:3b46429e556bc5d567c7589020f2ad4322a0e06ed902b45fac1ee8112f8667db`, failed to obtain a transport adapter and has no review proof/admitted finding. This source change supersedes that frozen candidate; it is not approved. Native review remains unavailable/pending. No native review/capture/correction APIs were invoked, no authority was mutated, and backend review `review-255621c88fa33d24` remains untouched.
- `skill_resolution: paths-injected`; both exact requested skills were read before this correction. TDD remains off; ordinary offline verification performed. Runtime boundary: existing injected controller/event harness and typed fixture only; actual browser/live checks NOT RUN. No installs, configuration/backend/shared changes, builds, services, remotes, credentials, commits, SDD or delegation.
- Full mirror #212 synchronized to this complete tracker and both copies read back for handoff.

## Preparation progress and next step

- [x] Read exact required skills, resolve root, confirm existing CodeGraph index, capture dirty baseline.
- [x] Map auth/layout, list/detail/nearby/map contracts, public card/preview/detail, styles, test patterns and package scripts.
- [x] Identify already-present nearby coordinate conversion and the CatalogBusiness type-level omission.
- [x] Identify pending-logout race boundary and native map source/cluster filtering requirement.
- [x] Create preparation document; full mirror save/readback and local readback are required handoff operations.
- [x] Parent reads both full copies, resolves exact links, and authorizes implementation.
- [x] WEB-SAVE-01 through WEB-SAVE-05 implementation/verification.

Preparation commands were read-only root/status/config/source/runner-presence inspection plus tracker/memory writes. No tests, typechecks, installs, builds, services, live requests, credentials/env probes, remotes, commits, SDD or review commands were executed. No app source was written.

Next step: parent reads this final tracker/full mirror #212 and handles deliverable review. Browser/live verification needs separate authorization. No further writer changes after final reporting unless requested.
