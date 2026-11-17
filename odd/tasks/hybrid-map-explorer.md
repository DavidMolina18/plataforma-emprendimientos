# Phase 3: Hybrid map explorer

Status: T1-T3 implemented offline, including the parent-requested in-map overlay correction below. The earlier below-map layout did not meet the original requirement. Production build and actual browser/provider evidence remain pending; no native review performed.

Relative locator: `odd/tasks/hybrid-map-explorer.md`.
Full mirror: Engram project `plataforma-emprendimientos`, observation #92, topic `odd/hybrid-map-explorer/tasks`. Store this entire document, not a summary; read both copies after each task.

## Objective and boundary

Deliver shared-filter Grilla/Mapa discovery: native clustered physical/hybrid businesses, selected preview, and a viewport-independent ONLINE rail. CatalogExplorer retains category/search ownership across toggles.

- Root: `C:/Users/Usuario/Downloads/Desarrollo/plataforma-emprendimientos`; one writer. Phase 3 implementation is authorized, unlike the superseded preparation-only receipt.
- Author only `apps/web` source/tests and this document/mirror. Preserve all initial API/shared/web/SQL/manifest/lockfile changes. No reset, stage, commit, install, dependency/backend/SQL edits, remote/service probes, credentials, SDD or native review. Parent owns the review boundary.
- Initial status/full tracked diff captured: 14 modified files, 307 additions/150 deletions, plus existing untracked location/SQL/docs and `.codegraph/`. Baseline work is not Phase 3 output.
- English technical artifacts; existing/requested UI neutral Spanish. Ordinary functional/regression checks, TDD disabled; no RED-first claim. Read `business-location-picker.md` and `business-postgis-map.md` in this directory.
- `skill_resolution: paths-injected`: read exact `work-unit-commits/SKILL.md` and `cognitive-doc-design/SKILL.md` under `C:/Users/Usuario/.config/opencode/skills/` first. Keep tests with behavior; 400 changed lines/task advisory, report overage rather than code-golf. No commits.
- Existing CodeGraph index used for structural preparation; tool omitted previously served source unavailable to this worker, so targeted reads recovered it. No Engram search/index mutation.

## Contract and acceptance

- Supplied public snake_case row: `{id,name,slug,tagline,logo_url,cover_url,modality,address,delivery_zones,category_id,category_name,category_slug,lng,lat}`. Nullable tagline/images/address; explicit PHYSICAL/HYBRID/ONLINE; numeric finite ranged coordinates. Dedicated Zod/type, no cast to Business. User-supplied, not deployed-provider verified.
- GET `/api/v1/businesses/map`, `{success:true,data:row[]}`; minLng/minLat/maxLng/maxLat/categoryId/search. Validate errors/envelope; no table fallback or invented points. Clamp latitudes, split wrapped longitude/antimeridian, deduplicate IDs, preserve zero and colocated distinct IDs.
- WhatsApp only from approved initial catalog exact ID/contact; absent contact omits action. Catalog images remain logo_image/cover_image. Shared catalog search covers name/tagline/category.name/story. ONLINE rail uses complete initial approved catalog, never viewport rows.
- Map: client-only lazy import, installed MapLibre native clustering/setData, Carto dark style, Medellin [-75.5812,6.2442], zoom 12.5; required viewport height/min-height/border. Dark controls and visible attribution. Debounce moveend 350ms, bounds getters, shared filters; abort plus generation invalidated immediately on schedule, including late error/finalizer protection.
- Visible unclustered features only receive actual 40px circular DOM logos; source/render synchronization, tiled feature dedup, remove absent markers, safe DOM image fallback, native cluster count/expansion plus keyboard-accessible controls. No raw-data overlay over clusters. Reduced-motion camera; selection closes with Escape/close and invalidation. Dark preview/detail/contact, compact collapsible ONLINE rail outside control/attribution/preview overlap.
- Accessible Grilla/Mapa segments alongside shared filters, cyan motion indicator `layoutId='viewModeIndicator'`, active bg-electricCyan/text-deepInk/font-bold. Preserve usable grid and state. Honest loading/empty/request/import/style/WebGL failure, retry/grid fallback. Dispose timers/abort/listeners/markers/map/resize/import guards under Strict Mode.

## T1 — Typed spatial client and regression tests

State: complete, offline helper/fake-fetch evidence only.

- [x] Dedicated contract/parser/query; public requests pass signal and omit credentials.
- [x] Debounce/request controller aborts and generation-guards success/error; disposal invalidates pending work.
- [x] Feature conversion, shared filters/ONLINE separation, stable-ID approved contact, zero/colocated identity.
- [x] Regression file `apps/web/src/components/map-explorer.test.ts`: six tests, query/envelope/error/malformed/empty/bounds/dedup/contact/filter/lifetime paths.
- Receipt: parent Test-Path checks True; `pnpm.cmd --filter @plataforma/shared build` exit 0. Exact map test command below passed 6/6 twice, exit 0. First web tsc failed TS2345 (test filters inferred categoryId:null); annotated DiscoveryFilters, reran tests 6/6 and tsc exit 0. `git diff --check` exit 0. No unresolved T1 failure.
- Authored T1 source/tests: map-businesses.ts 55 lines, map-explorer.ts initially 73 lines, map-explorer.test.ts initially 111 lines (239 total, correcting the preliminary estimated 252). Rollback only these new files; do not touch baseline API client/types. No DOM/WebGL evidence.

## T2 — MapExplorer and shared segmented discovery

State: complete offline; depends on completed T1. Actual browser evidence remains pending.

- [x] Native clustered map and accessible visible markers, selection/preview/contact, shared-filter requests/ONLINE rail, segmented integration, lifecycle/fallback behavior implemented above.
- [x] Extend production-seam regression checks for native marker selection/lifecycle, debounce/filter invalidation and source synchronization. Category/search remain outside the conditional views; actual React toggle/focus/Strict Mode mounting needs browser evidence.
- Receipt: exact map test command passed 8/8 twice (zero failed/skipped/cancelled), web tsc exit 0 twice, tracked whitespace exit 0. Adapter tests inject fake DOM/native map/ResizeObserver and fake request; they exercise production adapter source clustering/setData, visible unclustered pins, count expansion Promise, reduced motion, late expansion invalidation, source/render dedup, marker removal/listener cleanup/dispose/remount. No real DOM/WebGL/provider claim.
- Catalog category requests now abort/generation-guard responses and finalizers; initial catalog remains usable on error. Filters and ONLINE rail share production helper. Preview and rail now float inside the cinematic map; the original below-map placement was a requirement miss, corrected in the receipt below. Image URLs allow only HTTP(S), DOM fallback never uses innerHTML.
- Size: T2 approximately 494 changed lines including tests/integration (over advisory 400, no code-golf); final source snapshot 731 changed lines including T1, reconciled at T3. Rollback: new MapExplorer.tsx/map-explorer-map.ts plus T2 helper/test additions and CatalogExplorer hunks only; preserve baseline location/API/client/styles/dependencies.

## T3 — Verification and handoff (not native review)

State: complete within offline authorization; depends on completed T1/T2. Build/browser blockers recorded, not passed.

- [x] Final scope/status/diff versus dirty baseline; authored size/rollback, no baseline loss observed.
- [x] Exact foreground checks in order; record exits/counts/failures/fixes/reruns. New-file whitespace checks too.
- [x] Inspect build script/output/environment/build-time requests; forecast command/cost/side effects. Not run because it can access an unauthorized configured provider; typecheck is not build proof.
- [x] Check existing browser harness availability without installs/provider traffic; gaps below.
- [x] Update complete document/full mirror and request full readback of both at this checkpoint; hand off native review to parent.

### Initial implementation verification receipt (before overlay correction)

- Exact four-command sequence below rerun separately in foreground after final source edits: shared build exit 0; map tests exit 0 (8 passed, 0 failed/cancelled/skipped/todo); web tsc exit 0; `git diff --check` exit 0. Both Test-Path parents returned True. No unresolved required-check failures. Earlier T1 test annotation failure was fixed and rerun, not hidden.
- Additional exact regression command: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/location-picker.test.ts ../web/src/components/delivery-zones-selector.test.ts ../web/src/components/business-location.integration.test.ts ../web/src/components/product-gallery.test.ts ../web/src/components/NewBusinessForm.category.test.ts`: exit 0, 23 passed, 0 failed/cancelled/skipped/todo. Final observed total: 31 tests, not including repeated checkpoint passes.
- Each new source/test file and this document received the exact NUL whitespace check: exit 1 for file differences only, no whitespace diagnostics. Existing LF-to-CRLF warnings are not failures. Document checked again after final receipt edits. Optional `rg --count` diagnostic failed because rg is unavailable; used read-only Git numstats instead, no install.
- Final tracked snapshot: 15 modified files, 345 additions/178 deletions, with the original 14 files' numstats matching the 307/150 baseline. Only new tracked delta is CatalogExplorer.tsx (38 additions/28 deletions). All initial untracked paths remain; authored new files: map-businesses.ts 55, map-explorer.ts 113, map-explorer.test.ts 245, map-explorer-map.ts 143, MapExplorer.tsx 109 = 665 added lines. Aggregate Phase 3 source/test snapshot: 703 additions/28 deletions = 731 changed lines, excluding this document. T1 239; T2 approximately 494 including intermediate replaced test import; final snapshot excludes that edit churn. T2 exceeds advisory 400 honestly. T3 adds receipts only.
- Scope/rollback: authored files are the five new web files above, CatalogExplorer integration hunks, and this task document/full mirror #92. Remove only those to roll back; never reset baseline API/shared/forms/location/styles/types/manifest/lockfile files. No staging, commits, installs, SQL, remote operations, credentials, SDD or native review.

### Build and browser forecast

- Planned command: `pnpm.cmd --filter @plataforma/web build` -> installed script `next build`. Default output `apps/web/.next` (next.config.ts has no distDir override); compilation/type analysis and prerendering consume CPU/memory/disk and may update generated Next type metadata. Duration/cost not measured. Existing config enables React Strict Mode and repository-wide output tracing; no configuration changed.
- HomePage has revalidate=30 and awaits fetchApprovedBusinesses; that uses INTERNAL_API_URL or NEXT_PUBLIC_API_URL (localhost:4000 fallback), GET /api/v1/businesses and Next revalidation caching. Prerendering can therefore access the configured API/provider. No environment/credentials inspected, provider probed, or build launched; offline safety cannot be guaranteed with the authorized boundary. Browser-only MapLibre/Carto lazy import does not remove existing server-page fetches. Build remains pending until an authorized isolated/mocked provider setup exists.
- Local resolution check from web for @playwright/test, playwright, puppeteer, jsdom, react-test-renderer: all unavailable; diagnostic exit 0. No browser tool provided in this session, no harness installed. Fake elements/native adapter tests are not actual DOM, React mounting, accessibility, WebGL, CSS/layout or provider verification.

## Exact functional commands

From root, first `Test-Path -LiteralPath "packages/shared"` and `Test-Path -LiteralPath "apps/web"` before output generation. Shared build precedes consumers:

```powershell
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

API package is installed runner context only. For each new authored file use `git diff --no-index --check -- NUL <exact-relative-path>`; difference exit 1 alone is not whitespace failure. Run relevant existing web regressions. No source normalization has been invoked. No application source edits after final checks without affected reruns; receipt-only edits allowed afterward.

## Remaining evidence

Actual WebGL/DOM/mobile/focus/logos/attribution/Carto behavior and deployed RPC projection/APPROVED/RLS/grants remain unverified. No live provider or production build pass claimed. Parent owns native review; no review execution here.

## Requirement correction — Floating preview and ONLINE rail

- Parent structural readback correctly found preview/rail as siblings below the cinematic viewport. That avoided overlap by violating the requested in-map layout; previous offline completion was not proof of this visual requirement. Disk and full #92 mirror were read and reconciled equal before this correction. Both exact injected skills were reread (`skill_resolution: paths-injected`).
- Only MapExplorer.tsx and its existing map-explorer.test.ts changed, plus this document/full mirror. Preview and ONLINE rail are now absolute children of the same relative `h-[calc(100vh-220px)] min-h-[560px]` viewport. No wrapper closes the map before the overlays.
- Preview: bg-carbon/95, backdrop-blur-md, border-slateVeil, visible h-24/sm:h-28 cover with image-failure handling, existing name/category/address/close/WhatsApp behavior and exact detail label `Ver historia`. Top/left positioning reserves right-side navigation; overflow-y-auto and explicit lower edges keep it above the rail in both collapsed/expanded states.
- Rail: absolute bottom-12 on mobile / sm:bottom-8 (48px/32px attribution reservation), fixed 132px expanded / 48px collapsed, horizontal compact h-16 cards w-44/sm:w-52, existing logos/detail actions, complete initial approved ONLINE data and shared filters unchanged. Status is suppressed while a preview is selected and has a bounded scroll height above the rail. CSS reservations are structurally checked, not measured in a browser.
- Proof: exact `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts` exit 0, 9 passed/0 failed/cancelled/skipped/todo (original eight plus one TypeScript-AST structural regression against production JSX). It checks viewport ancestry, absolute positioning, height/rail/preview reservations, mutually exclusive status, visible cover classes and `Ver historia`; not DOM/WebGL/pixel coverage.
- `Test-Path -LiteralPath "apps/web"` True; exact `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` exit 0; `git diff --check` exit 0. NUL checks for both corrected untracked source/test files exit 1 for file differences only, no whitespace errors. No source normalization or source edits after these checks. Receipt-only edits followed, with document whitespace recheck/readback.
- Updated source inventory: MapExplorer.tsx 106 lines, map-explorer.test.ts 287; other authored files unchanged. Aggregate Phase 3 source/test snapshot now 742 additions/28 deletions = 770 changed lines (previous receipt remains historical). Rollback this correction only within those two files; preserve every other baseline/authored hunk. No native review commands, dependency/backend edits, installs or provider probes. Parent retains review/inventory declaration responsibility; build/browser gaps above remain pending.
