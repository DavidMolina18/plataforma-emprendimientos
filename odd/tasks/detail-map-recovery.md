# Restore business details and resilient maps

Status: authorized local implementation and all six final offline checks completed on 2026-11-24. DETAIL-01 and MAP-03 follow-up requirements are implemented; SPATIAL-02 and all prior dirty edits are preserved. Browser/deployed verification remains pending; no review has started.

Relative locator: `odd/tasks/detail-map-recovery.md`
Full-document memory mirror: project `plataforma-emprendimientos`, topic `odd/detail-map-recovery/tasks`.

## Objective, problem and why

Restore public business detail navigation, align spatial image contracts with `logo_image` / `cover_image`, and prevent recoverable map resource errors from destroying usable maps. Preserve genuine not-found behavior, explicit operational failures, and the existing gallery fail-explicit policy.

At baseline, the local detail fetch converted HTTP 500/503 and network rejection into `null`, which the route presented as not-found. Correcting that masking alone does not prove the reported detail failure is fixed: DETAIL-01 must reproduce and repair a demonstrable local detail failure without speculative backend changes. The deployed failure remains unverified.

At baseline, the explorer treated every MapLibre error event as fatal and removed the map. The requested fallback is narrower: show it only when map construction fails because WebGL is unavailable. Tile/font errors must keep the map; elapsed time must never trigger fatal fallback.

## Verified preparation evidence (baseline)

- `apps/web/src/app/emprendimientos/[slug]/page.tsx` already types params as a Promise and awaits it in both page and metadata. Preserve this Next15 behavior.
- `apps/web/src/lib/api.ts:101` returned `null` for simulated 404, 500, 503 and network rejection.
- `apps/api/src/modules/business/business.routes.ts` orders `/map` and `/nearby` before `/:slug`; the card href is already `/emprendimientos/${business.slug}`.
- `business.controller.ts:165` filters APPROVED and embeds category without `!inner`. Detail then requires the gallery RPC and view increment.
- `business.engagement.test.ts` explicitly requires missing gallery migration errors; do not fabricate a successful empty gallery. The SQL gallery function returns `[]` for an approved business with no images and `null` when approval eligibility disappears.
- `map-explorer-map.ts:158` invokes the fatal callback for a simulated generic tile error. `MapExplorer.tsx:52` disposes the map on that callback. `LocationPicker.tsx` also labels every error event as map unavailable.
- `lib/map-businesses.ts` requires `logo_url` / `cover_url` and rejects a canonical image-field fixture. Nearby parses canonical names and translates them. Backend spatial handlers pass RPC output through; deployed RPC projections have not been inspected.
- MapLibre CSS is imported by `app/layout.tsx`. Explorer and picker have explicit nonzero CSS heights. No CSP was found in the inspected web configuration/source; hosting headers and computed browser dimensions remain unverified.
- Public unauthenticated CARTO style retrieval succeeded with version-8 JSON. This is not browser, tile, glyph, CORS or WebGL verification.

## Scope and constraints

### Authorized now

The user explicitly authorized finishing the interrupted local implementation on 2026-11-24, superseding only the preparation-only checkpoint. One writer, direct ODD, no SDD. Update and read back this tracker/full mirror before source writes and after each unit. Preserve all prior dirty edits. No installation, commits, remote execution, private service requests, credentials or environment-value inspection, SQL/dependency changes or native review. Parent retains review coordination; do not invoke review. Implementation checks remain offline; do not run a service-fetching web production build.

### Planned implementation boundary

Implementation remains limited to the three stable units below and the focused follow-up acceptance added here. The new authorization includes minimal `getBySlug` controller/tests changes for explicit public columns and best-effort views, public detail schema/tests, and a shared local raster style with glyph-independent cluster counts. Read SQL/types as evidence only; do not assume missing deployed columns/migrations, modify SQL, disable gallery failures, or expand public eligibility. Exact deployed Supabase errors cannot be verified without a supplied log or explicitly authorized live access. Do not invent a deployed cause to close the task.

Preserve navigation, Next15 async params, authentic 404s, approved-only detail access, gallery fail-explicit semantics, nearby ordering and cancellation, clustering/counts, selection, attribution, map cleanup and location value persistence. Views become best-effort only under the focused follow-up authorization. No dependency/configuration churn or unrelated cleanup. Artifacts use English; preserve existing application language unless explicitly changed.

## Tasks and acceptance

### DETAIL-01 — Reproduce and repair local detail failure

- [x] Trace card navigation through page/metadata, fetch envelope and backend detail response using offline doubles.
- [x] Reproduce a concrete local detail failure and record its inputs, observed failure and causal path before selecting the smallest fix. Do not mark this task complete merely because a false 404 becomes an operational error.
- [x] Repair the demonstrated local failure within existing gallery fail-explicit policy; no speculative backend change or fallback gallery fabrication.
- [x] Preserve real missing/unapproved resource not-found behavior. Surface network, 5xx and invalid response failures as operational errors, not missing businesses.
- [x] Preserve awaited Promise params in both route entry points; cover valid detail data, encoded slug, genuine absence, operational failure and the reproduced masking defect.
- [x] Record focused test result and local runtime-boundary evidence. Actual browser navigation remains pending if no browser harness is available.

Planned files: `apps/web/src/lib/api.ts`, `apps/web/src/app/emprendimientos/[slug]/page.tsx`, a minimal adjacent error boundary/helper if justified, and adjacent tests. Backend inspection: `apps/api/src/modules/business/business.controller.ts`, `business.routes.ts`, `business.engagement.test.ts`.

Rollback boundary: remove only DETAIL-01 fetch/detail/error-presentation changes and its focused tests; keep spatial/map units independent.

DETAIL-01 receipt: partial. Reproduced 500/503/network rejection returning null and selecting not-found; fixed by reserving null for HTTP 404, validating approved detail/gallery envelopes and surfacing operational failures through a neutral retry/catalog error boundary. No backend/gallery policy changes. `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-detail.test.tsx`: 5 passed, zero failed; web nonincremental typecheck exit 0. Fetch-boundary doubles and static UI rendering exercised locally; deployed root cause and actual browser navigation remain unverified. No second defect was invented to close the remaining reproduction/repair criteria.

### SPATIAL-02 — Normalize canonical spatial images

- [x] Establish explicit boundary normalization for `logo_image` / `cover_image` in spatial rows and map consumers; avoid unsafe casts.
- [x] Decide and document whether historical `logo_url` / `cover_url` aliases remain accepted. If accepted, normalize once with deterministic canonical-field precedence; do not silently change unrelated fields.
- [x] Keep backend RPC pass-through and nearby semantics unless a concrete local defect requires an authorized change.
- [x] Cover canonical names, null images, malformed input, supported aliases, nearby conversion and production marker/preview field consumption; browser image delivery remains pending.
- [x] Preserve coordinates, zero values, public eligibility, category data and distance ordering; record focused checks and rollback evidence.

Planned files: `apps/web/src/lib/map-businesses.ts`, `lib/nearby-businesses.ts`, `components/map-explorer-map.ts`, `components/MapExplorer.tsx`, and adjacent map/nearby tests.

Rollback boundary: revert only spatial image normalization, corresponding consumer changes and fixtures/tests, preserving detail and map lifetime behavior.

SPATIAL-02 receipt: implemented offline. Historical RPC aliases remain accepted at the parser boundary only; canonical fields, including null, take precedence and malformed canonical values fail validation. Map marker, preview and nearby conversion now use canonical fields. Backend unchanged. `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/lib/spatial-images.test.ts`: 22 passed, zero failed; web nonincremental typecheck exit 0. HTTP doubles, schema and production-source assertions are not browser image-delivery proof.

### MAP-03 — Keep maps alive after recoverable errors

- [x] Show unavailable fallback only for constructor WebGL initialization failure. Do not use generic constructor/import failures, runtime error events or elapsed time as equivalent WebGL evidence.
- [x] Remove the existing explorer timeout-to-fatal behavior; do not introduce any timeout fatal fallback.
- [x] Recoverable tile/font/style-resource errors retain the map instance, controls, interaction and data. Present operational diagnostics separately from WebGL fallback where necessary.
- [x] Apply the same constructor-only fallback rule to Explorer and LocationPicker, retaining controlled location values.
- [x] Defer construction until container width and height are both positive, and resize on load in BOTH Explorer and LocationPicker; clean up pending mounting observers and mounted resources.
- [x] Test constructor WebGL failure, non-WebGL operational failure distinction, resource errors before and after load, later recovery, no timeout fallback, single cleanup and remount.
- [x] Preserve nearby ownership, clustering, filters, selection, attribution, resize handling and cancellation.
- [ ] Record real browser visual verification when available; otherwise explicitly leave WebGL rendering, tile/font delivery, visual sizing and interaction verification pending.

Planned files: `apps/web/src/components/map-explorer-map.ts`, `MapExplorer.tsx`, `LocationPicker.tsx`, minimal shared map-error helper if justified, and adjacent tests.

Rollback boundary: revert only MAP-03 error/fallback/lifetime changes and tests; retain independent detail/image-contract fixes.

MAP-03 receipt: implemented offline, visual verification pending. Both maps use `components/map-lifecycle.ts`: wait for positive width AND height, resize on load and subsequent measurable resizes, and remove observers/listeners/map once. Only constructor `GPUInitializationError` selects unavailable fallback; installed MapLibre ESM export was verified locally. Import/other setup failures have separate operational copy, runtime resource errors retain the map, idle/load clear resource notices, and the fatal timeout is removed. Picker binding delegates map removal to the shared lifecycle. Focused map/location/nearby/lifecycle command (the three original component suites plus `../web/src/components/map-lifecycle.test.ts`) passed 28/28; web nonincremental typecheck exit 0. Initial run passed 26/28 because two old nearby fixtures had no dimensions; supplied explicit measurable dimensions, then reran successfully. Fake maps/timers verify lifecycle and continued requests, not real rendering.

## Focused follow-up: implemented and checked offline

This section reopens the existing IDs rather than creating a parallel task lifecycle. Prior receipts above describe the earlier candidate, not completion of the new requirements.

### DETAIL-01 — Explicit detail projection and best-effort views

Evidence:

- `business.controller.ts:169-174` currently selects `*, category:categories(*)`. The local generated business Row (`packages/shared/src/types/supabase.ts:77-99`) contains the fields below; category Row contains `id`, `name`, `slug`, `created_at`. No local evidence identifies an invalid selected column, and no deployed database error/log was provided.
- After successful approved detail and gallery retrieval, lines 185-202 await `increment_business_views`. Non-`PGRST202` RPC errors throw 500. `PGRST202` triggers a direct UPDATE whose error also throws 500. Promise rejection escapes to the error middleware. Thus optional analytics can demonstrably abort an otherwise successful detail response.
- `apps/api/sql/0001_atomic_increment_views.sql:9-18` defines the matching `target_slug` RPC, returns void, and atomically updates the counter. Its local existence does not prove deployment. Existing success response always adds one; after best-effort failure it must not pretend the increment succeeded.
- `api.ts:27-39` already accepts optional/nullable `address` and `instagram_url` through the shared schema. The public extension currently requires `gallery`; missing/null gallery is rejected by the previous frontend test. Only successful detail envelopes may normalize missing/null gallery to `[]`; backend gallery RPC errors still fail explicitly, and approval-race null remains not-found.

Planned local public projection, based on repository types (not a deployed-schema certification):

`id,name,slug,tagline,story,whatsapp,category_id,logo_image,cover_image,views_count,status,created_at,updated_at,address,instagram_url,latitude,longitude,modality,delivery_zones,category:categories(id,name,slug)`

- [x] Replace detail wildcards with the explicit local public-column projection; exclude `owner_id`, raw `location` and private relationships. Preserve category's optional left-embed semantics.
- [x] Make the entire view increment attempt best-effort: returned RPC error, rejected RPC promise, missing-function fallback and returned/rejected fallback UPDATE must never turn valid detail/gallery into 500. Preserve successful increments; return the previously read count when increment success is not established.
- [x] Preserve actual detail-select errors, genuine absence/unapproved 404s, and gallery fail-explicit behavior. Never catch the gallery failure in a broad best-effort block.
- [x] Public detail schema accepts optional/nullable `instagram_url` and `address`; optional/null gallery normalizes to `[]` only inside an otherwise valid successful approved-detail response. Keep malformed arrays/entries and operational envelopes invalid.
- [x] Extend offline route tests to assert projection/absence of private fields, counter success/error/rejection/fallback paths and unchanged gallery failure/approval-race behavior. Update the frontend missing-gallery expectation for the newly authorized normalization.
- [x] Keep exact deployed diagnosis and real browser navigation explicitly pending unless new authorized evidence becomes available.

Planned paths: `apps/api/src/modules/business/business.controller.ts`, `business.engagement.test.ts` and only other affected adjacent route fixtures; `apps/web/src/lib/api.ts`, `business-detail.test.tsx`. No SQL/types changes unless separately justified and authorized.

Rollback boundary: remove only follow-up explicit-projection/counter/schema changes and matching tests, retaining the earlier masking fix, error UI and SPATIAL-02 work.

2026-11-24 DETAIL-01 follow-up receipt: implemented offline. Before the fix, `pnpm.cmd --filter @plataforma/api exec tsx --test --test-name-pattern="valid detail survives a returned view increment failure" src/modules/business/business.engagement.test.ts` failed 0/1 (exit 1): approved `example`, views 9, valid empty gallery, increment RPC returned XX000; actual HTTP 500 versus expected 200. The optional counter throw after valid detail/gallery caused the failure. The bounded counter catch now preserves the old count on returned/rejected RPC or fallback errors; gallery and select failures remain outside it. The exact explicit projection excludes owner/raw location and keeps a left category embed. Optional/null gallery is normalized only in validated successful approved envelopes. Focused `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.engagement.test.ts`: 24 passed, zero failed, exit 0. Focused `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-detail.test.tsx`: 6 passed, zero failed, exit 0. Local loopback Express HTTP doubles cover the reproduced failure, projection, increment success/failure/fallback, select errors and independent explicit gallery failures/approval race; not deployed/browser proof. Existing rollback boundary above applies. Final regression/typechecks pending.

### MAP-03 — Shared local CARTO raster style and visible counts

Evidence:

- Explorer (`map-explorer-map.ts:8`) and picker (`location-picker.ts:6`) currently reference the external vector style JSON. A local raster specification removes that style-document/vector-font dependency but still requires public raster tile delivery; it is not an offline map.
- The existing `discovery-count` symbol layer uses `text-field: ['get', 'point_count_abbreviated']`. Cluster DOM buttons currently provide only an accessibility label and transparent hit target; visible numbers depend on the symbol layer.
- Context7 raster/HTML-cluster examples were consulted. Installed MapLibre is 6.17.0: its actual style validator accepted a symbol text style without `glyphs`, and `src/render/glyph_manager.ts:237-244` draws glyphs locally when no glyph URL exists. Therefore missing `glyphs` is NOT a proven validation/runtime failure in this version. DOM counts are nevertheless the smallest explicit way to avoid glyph coupling entirely.

- [x] Add one shared local, typed `StyleSpecification` used by BOTH Explorer and LocationPicker: version 8, raster source, `tileSize: 256`, source zoom 0..20, and a raster layer with visible maximum-zoom behavior checked.
- [x] Use these literal URL templates, not Markdown links or unresolved subdomain placeholders:
  - `https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`
  - `https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`
  - `https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png`
- [x] Include OpenStreetMap and CARTO attribution in the raster source and retain visible attribution controls. Do not introduce an external style JSON, glyph endpoint, sprite endpoint or dependency.
- [x] Replace the cluster symbol-text dependency with visible DOM count labels on the existing cluster buttons; keep native GeoJSON clustering, circle layer and expansion zoom. Reconcile both count text and accessible labels when a retained cluster target changes.
- [x] Preserve constructor-only WebGL fallback, positive dimension guards, resize-on-load, one-owner cleanup, nearby ownership/circle/user marker, filters, image markers and selection.
- [x] Add `apps/web/src/components/map-style.test.ts` for exact raster specification, URLs, attribution and both consumer wiring. Extend map/lifecycle tests for visible cluster counts, retained count changes, expansion behavior, source sync and unchanged recovery/cleanup.
- [ ] Actual CARTO raster rendering, browser count visibility, maximum-zoom behavior and navigation remain pending when the browser harness is unavailable; no live provider request is performed in preparation.

Planned paths: a small shared style module under `apps/web/src/components/`, `location-picker.ts`, `LocationPicker.tsx`, `map-explorer-map.ts` and adjacent style/map/lifecycle tests.

Rollback boundary: remove only raster-style/cluster-count follow-up changes and tests; retain the earlier map lifecycle, canonical images and all unrelated dirty edits.

2026-11-24 MAP-03 follow-up receipt: implemented offline. Both consumers use the same typed local style with literal CARTO raster URLs, source zoom 0..20, linked attribution, no glyphs/sprite/style-document request and no exclusive layer maxzoom cutoff. Cluster counts are visible DOM text; retained targets update count, accessibility label and click destination while keeping native clustering/circles/expansion. `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/location-picker.test.ts ../web/src/components/map-lifecycle.test.ts ../web/src/components/map-style.test.ts`: final focused run 31 passed, zero failed, exit 0. Initial run 30/31 exposed the old lifecycle assertion expecting two discovery layers; updated to one circle layer after removing the symbol layer, then reran. Fake DOM/maps verify retained count 3 to 12, updated expansion destination, source sync, recovery and cleanup; style assertions verify no layer cutoff, not rendered maximum-zoom/browser/provider delivery. Existing rollback boundary above applies. Browser/deployed checks remain pending; no live provider requests.

### Planned follow-up checks

Ordinary regression mode is unchanged. After implementation (NOT executed for this preparation), run from root using the installed API `tsx`/Node test runner and web tsconfig:

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/location-picker.test.ts ../web/src/lib/business-detail.test.tsx ../web/src/lib/spatial-images.test.ts ../web/src/components/map-lifecycle.test.ts ../web/src/components/map-style.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.nearby.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.moderation.test.ts
pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

The new style test path is planned and must exist before running that command. Existing prior passes do not certify the follow-up. No source tests/builds or live services were executed for this tracking-only preparation; only installed-library read-only validation was run.

## TDD and required checks

TDD is disabled / not explicitly enabled for this feature. Sources: `odd/tasks/whatsapp-analytics-product-gallery.md:23`, `odd/tasks/nearby-catalog.md:15`, and `odd/tasks/nearby-businesses-endpoint.md:32`. Inspected package manifests contain no explicit TDD mandate; global Gentle state has no TDD property and the repository has no `openspec/config.yaml`. Test-framework presence does not enable TDD. Ordinary focused and regression tests are required; do not claim a mandatory RED-first cycle.

Runner: installed API-package `tsx`, Node `node:test`, and web tsconfig for frontend tests. Use `pnpm.cmd` on Windows without changing execution policy. Run from repository root with installed dependencies; add each new focused test path explicitly to the matching command.

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/location-picker.test.ts ../web/src/lib/business-detail.test.tsx ../web/src/lib/spatial-images.test.ts ../web/src/components/map-lifecycle.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.nearby.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.moderation.test.ts
pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

Build commands for reference only; not required or executed in this bounded implementation:

```powershell
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api build
pnpm.cmd --filter @plataforma/web build
```

Shared consumers resolve `packages/shared/dist`; when a future shared build is necessary, verify the output parent and build shared before consumers. Web build writes `.next` and may fetch the API during homepage prerender (`app/page.tsx:5-8`); isolate that boundary with an authorized local fixture before claiming an offline build. Do not run the service-backed endpoint harness.

## Progress and verification ledger

| Item | Status / evidence |
|------|-------------------|
| Diagnosis | Complete, read-only; concrete findings above, deployed root cause not established |
| Prior preparation frontend checks | 23 passed, zero failures; exact first command above |
| Prior preparation API checks | 51 passed, zero failures; exact second command above; gallery warnings are negative-path fixtures |
| Prior preparation typechecks | Shared, API and web nonincremental no-emit commands exited 0 |
| Prior preparation workspace | Clean Git status and whitespace check; Node 24.13.0, pnpm 12.18.0 |
| DETAIL-01 | Implemented offline; prior masking fix preserved; reproduced counter-caused HTTP 500 fixed with explicit public projection, best-effort views and nullable gallery normalization |
| SPATIAL-02 | Implemented offline; canonical fields with legacy boundary compatibility, 22 tests and web typecheck pass |
| MAP-03 | Implemented offline; prior lifecycle preserved; shared local raster style and glyph-independent retained DOM counts checked; browser rendering pending |
| Actual browser verification | Pending; Playwright, Puppeteer, jsdom and react-test-renderer were not resolvable locally |
| Tracking | Full document mirror #129 updated and read back after each unit; final readback required after this receipt |

### Final ordered verification (prior candidate)

After the final source changes, all six commands in the required-checks block ran separately in the foreground, in the listed order:

| Check | Observed result |
|-------|-----------------|
| Frontend command, including all three new focused test paths | 37 passed, zero failed/cancelled/skipped; exit 0 |
| API regression command | 51 passed, zero failed/cancelled/skipped; exit 0; expected gallery negative-path warnings |
| Shared nonincremental no-emit typecheck | Exit 0, no diagnostics |
| API nonincremental no-emit typecheck | Exit 0, no diagnostics |
| Web nonincremental no-emit typecheck | Exit 0, no diagnostics |
| `git diff --check` | Exit 0; only Git LF/CRLF conversion warnings |

Each new untracked file also passed `git diff --no-index --check -- NUL <path>` with no whitespace errors; exit 1 denotes the expected new-file difference. No build, browser/provider execution, backend/SQL/dependency change, installation, credentials, remote execution, commit or native review was performed. The final candidate contains only web source/tests plus this tracker. Parent assessment is pending, not claimed complete.

Preparation results are baseline evidence, not proof of future edits. Each unit must record fresh command/result receipts, actual runtime harness scenario or an honest pending boundary, and its rollback boundary. Missing browser verification is a gap, not N/A or a pass.

### Final ordered verification (2026-11-24 follow-up)

After the final source edits, all six exact commands in **Planned follow-up checks** ran separately, foreground, in the listed order:

| Check | Observed result |
|-------|-----------------|
| Seven-file frontend command, including `map-style.test.ts` | 41 passed, zero failed/cancelled/skipped; exit 0 |
| Four-suite API command | 55 passed, zero failed/cancelled/skipped; exit 0; expected gallery negative-path warnings |
| Shared `tsc --noEmit --incremental false` | Exit 0, no diagnostics |
| API `tsc --noEmit --incremental false` | Exit 0, no diagnostics |
| Web `tsc --noEmit --incremental false` | Exit 0, no diagnostics |
| `git diff --check` | Exit 0; only Git LF/CRLF conversion warnings |

Initial reproduction and focused receipts remain above. Current source changes include the bounded API controller/tests plus web changes, unlike the prior candidate. No build, install, SQL/dependency/configuration change, credential inspection, remote/live private/provider request, commit, push, PR or native review was performed. Browser navigation, actual raster delivery, WebGL/visual sizing/count visibility/maximum-zoom interaction, deployed root cause and parent assessment remain pending. This is offline implementation completion, not deployed verification or review approval.

All eight untracked files, including this tracker, also passed `git diff --no-index --check -- NUL <path>` without whitespace diagnostics (new-file difference exit 1); the tracked whitespace check was repeated successfully. Only LF/CRLF conversion warnings were printed.

## Next

Hand off the implemented candidate and final tracker/full mirror #129 to the parent for verification coordination. Preserve all dirty work and gallery fail-explicit behavior. Exact deployed Supabase diagnosis and actual browser verification remain pending; do not infer deployment state or start native review.
