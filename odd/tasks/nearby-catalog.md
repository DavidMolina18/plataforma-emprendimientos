# Nearby catalog discovery

## Objective and scope
Integrate opt-in browser geolocation and radius filtering into the public catalog in `apps/web`, preserving Dark Void styling and existing non-nearby discovery. Both grid and map must consume the same nearby response, ordered by distance. No backend, SQL, dependencies, remote operations, commits, or SDD changes are authorized.

## Problem and approach
The catalog and map currently fetch independently; nearby mode needs explicit ownership so viewport requests cannot overwrite nearby rows. Use the existing public business fields with an optional distance, validate external rows, and surface incompatible responses rather than fabricating display data. Do not probe a deployed API. `null` radius means no radius parameter, consistent with the endpoint's nullable RPC argument.

## Constraints
- Browser geolocation only on explicit click; clear loading and permission/unsupported/timeout errors. No coordinate persistence or logging.
- Accessible Spanish controls: Cerca de mí; 1 km, 3 km, 5 km, Toda la ciudad; close/reset. Initial nearby radius: 3 km.
- Abort/invalidate obsolete requests and geolocation callbacks on reset/unmount.
- User marker and geographic radius overlay must clean up on reset/disposal; restore viewport discovery on exit.
- Preserve existing category/search behavior, public contact eligibility, and map fallback.
- TDD: off (existing documented ordinary-check mode in nearby-businesses-endpoint and hybrid-map-explorer task documents). Runner: installed API-package tsx with node:test and web tsconfig. Do not infer TDD from framework presence.
- About 400 authored changed lines per task is advisory only; preserve clear code and complete tests rather than artificial splitting or compression.

## Tasks and acceptance
- [x] T1 — Add distance formatting and a typed nearby data boundary with focused offline tests. Missing distance returns null; meters round to tens; kilometers have one decimal; omit null radius/category and reject malformed external data safely.
- [x] T2 — Integrate cancellable nearby catalog state, accessible geolocation/radius/reset controls, distance badges, and shared grid/map results. Cover stale callbacks/responses and filters without changing backend behavior.
- [x] T3 — Add nearby-controlled map session, user radar marker, radius polygon, smooth radius-specific flyTo, and selected-pin distance. Verify overlay cleanup, viewport suspension/restoration, and existing map regressions.

## Applicable checks
- `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/nearby-discovery.test.ts ../web/src/components/map-explorer.test.ts`
- `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false`
- `git diff --check`
- No browser/WebGL or live API proof is claimed by offline fake-map tests. Native review is parent-owned under the user's enabled switch; this implementation does not invoke that lifecycle.

## Progress and evidence
All three implementation tasks are complete locally. Checks were run in the foreground using the exact commands above.

| Task | Observed evidence |
| --- | --- |
| T1 | Initial focused run: 12 passed, 0 failed/skipped; TypeScript and whitespace checks passed. Formatter boundaries, null query omission, envelope/coordinate/display validation, public eligibility, distance ordering and map adaptation are covered. |
| T2 | Catalog/session checkpoint: 14 passed, 0 failed/skipped; TypeScript and whitespace checks passed. Final tests also verify shared rows and production wiring. Explicit opt-in, distinct location errors, default radius/reset, stale callbacks/responses and server-owned search semantics are covered. |
| T3 | Final focused run: 18 passed, 0 failed/skipped; TypeScript passed. Fake-map tests cover pre-load rows, cancellation of queued/in-flight viewport work, flyTo suppression/resumption, zooms 14.5/13/12, reduced motion, geographic circle, user radar lifecycle, disposal and unchanged map regressions. |

Additional offline command: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/location-picker.test.ts` — 5 passed, 0 failed/skipped. Final `git diff --check` passed; Git emitted only CRLF conversion warnings.

No failed required checks. No browser/WebGL or real permission-dialog verification was run; tests use helper behavior, source inspection and fake native maps. The live RPC display contract remains unverified because SQL is absent: the client accepts the existing approved spatial Business shape with numeric latitude/longitude, rejects incompatible payloads clearly, and does not invent alternate flat fields. No remote/service requests, dependencies, backend/SQL edits, coordinate logging/persistence or commits were performed.

## Rollback and next step
Rollback boundaries: T1 removes `formatDistance.ts`, `nearby-businesses.ts` and optional distance fields; T2 removes `nearby-discovery.ts` and the nearby controls/badge/props in CatalogExplorer, BusinessCard and MapExplorer; T3 removes `nearby-map.ts`, nearby session ownership/overlays and the viewport `cancel` method. Remove associated cases in `nearby-discovery.test.ts` with each unit. These client-only units depend on T1 before T2/T3; no data migration exists. Next: parent-owned native review, followed by separately authorized browser/live-contract validation if required.

## Follow-up: exact nearby RPC response contract (2026-11-27)

Status: N4/N5/N6 implemented and verified locally; parent confirmed preparation tracker/full mirror #107 before source edits. Parent-owned candidate review remains pending. Historical T1/T2/T3 completion and evidence above remain unchanged; their assumed full-Business fixture did not establish compatibility with the newly supplied projection.

### Diagnosis and bounded approach
- The user supplies exactly `id`, `name`, `slug`, `tagline`, `logo_image`, `cover_image`, `modality`, `address`, `delivery_zones`, `category_id`, `category_name`, `category_slug`, `lng`, `lat`, `distance_meters`. This is authoritative user-supplied intent, not a live database inspection.
- `apps/web/src/lib/nearby-businesses.ts` currently requires full detail fields, nested category, latitude/longitude and an APPROVED status. Both HTTP parsing and `nearbyMapRows` use that incompatible schema. The existing HTTP tests send full Business fixtures, masking the mismatch.
- `getNearby` in `apps/api/src/modules/business/business.controller.ts` passes RPC data through unchanged. Shared RPC return typing currently knows only `distance_meters`. Local SQL contains no nearby RPC definition or eligibility predicate; do not assert live public eligibility or manufacture APPROVED status.
- Prefer a dedicated frontend RPC schema and typed catalog adapter, keeping raw `lat`/`lng`/`distance_meters`, normalized latitude/longitude, and nested category for display. Use a narrow catalog projection where required rather than fabricated detail/contact fields or a cast to full Business. Preserve the full detail contract. Default only absent nullable/optional presentation values; no invented WhatsApp, coordinates, distance or identity.
- Do not add an unsupported legacy/full-row union just to retain old fixture assumptions. Preserve cancellation, nearby source ownership, existing map styling/lifecycle changes, server filtering, stable ascending distance order, and omission of the radius parameter for Toda la ciudad.

### Open work and acceptance
- [x] N4 — Align the frontend boundary and its grid/map catalog contract with exact RPC rows; keep API/SQL/dependencies unchanged unless evidence requires otherwise.
- [x] N5 — Replace wrong HTTP fixtures with realistic exact RPC rows. Verify radius 1 and null-radius requests succeed offline, zero coordinates and distance survive, raw/map and normalized/grid fields agree, nested category renders or safely remains absent, nullable/optional presentation fields do not break display, ties remain stable, and missing/invalid identity, nonfinite/out-of-range coordinates and invalid distance are rejected.
- [x] N6 — Verify no contact CTA is fabricated when the RPC has no WhatsApp/status. Retain legitimate full-catalog contact behavior and all cancellation/source-ownership regressions; record exact check results and limitations before completion.

### Verification and preparation evidence
- Baseline focused command: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/nearby-discovery.test.ts ../web/src/components/map-explorer.test.ts ../web/src/lib/spatial-images.test.ts` — 24 passed, 0 failed/skipped before implementation.
- Offline inline reproduction using the exact supplied columns and a mocked Response: both radius 1 and null radius throw `La respuesta de emprendimientos cercanos no es compatible con el catálogo.` The first inline attempt failed due to PowerShell/native argument quoting; the corrected stdin tsx execution reproduced both failures without writing source files.
- Required after implementation: rerun the focused command above; `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false`; `git diff --check`.
- Only if API/shared contracts change: `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.nearby.test.ts`; `pnpm.cmd --filter @plataforma/api exec tsc --noEmit`; `pnpm.cmd --filter @plataforma/shared exec tsc --noEmit`. The API regression harness uses a temporary loopback listener and mocked Supabase; it is not a dev server or a private-service probe.
- TDD remains off; use ordinary focused checks. No installs, dependency/SQL/env/credential changes, remote/private services, browser/dev servers/builds, commits, native review or SDD in this follow-up.
- No application source changed during preparation. Existing dirty map/layout/lifecycle/test work is outside the rollback boundary. No browser, WebGL, permission-dialog or live API/database claim is made.

### Implementation outcomes
- N4: `nearbyBusinessSchema` validates flat RPC identity/modality/coordinates/distance, strips unrelated detail fields and returns typed `NearbyBusiness` with raw spatial fields and normalized aliases/category. Nullable/omitted presentation text, images/address, delivery zones and category are normalized without fabricated detail/contact/status/date fields. Null/omitted distance remains null/undefined rather than becoming zero. `nearbyMapRows` adapts only these validated rows, with empty category display strings where its existing map projection requires strings.
- N4: Added `CatalogBusiness`, a card/grid presentation-only Pick of the unchanged full `Business` contract. Nearby state holds `NearbyBusiness[]`; catalog selection returns the presentation contract. The contact helper accepts absent contact metadata but still requires APPROVED and a valid real WhatsApp number. No API, shared package, SQL or dependency changes were needed.
- N5/N6: Corrected HTTP fixtures in `nearby-discovery.test.ts` and `spatial-images.test.ts`. Added radius 1/null request success, zero values, stable distance ties, grid/map feature/pin ordering, raw/normalized category/coordinate agreement, null/missing presentation and distance handling, malformed identity/spatial/distance rejection, absent nearby contacts and legitimate full-catalog contacts. Existing stale request/geolocation and nearby/viewport ownership tests still pass.

| Foreground command after final normalizers | Result |
| --- | --- |
| `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/nearby-discovery.test.ts ../web/src/components/map-explorer.test.ts ../web/src/lib/spatial-images.test.ts` | Exit 0; 26 passed, 0 failed/cancelled/skipped. |
| `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | Exit 0; no diagnostics. |
| `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-lifecycle.test.ts ../web/src/components/map-style.test.ts ../web/src/components/location-picker.test.ts` | Exit 0; 20 passed, 0 failed/cancelled/skipped. |
| `git diff --check` | Exit 0; CRLF conversion warnings only. |

Runtime evidence: mocked HTTP plus existing fake native-map harnesses exercise response parsing, grid selection, feature/pin publication, source ownership and cancellation. Actual browser/WebGL, geolocation permission dialogs and live API/database behavior remain unverified and were not authorized. Conditional API/shared commands were not applicable because neither package changed.

Rollback boundary: revert only this follow-up's hunks in `apps/web/src/lib/nearby-businesses.ts`, `apps/web/src/types/business.ts`, `apps/web/src/components/BusinessCard.tsx`, `BusinessGrid.tsx`, `nearby-discovery.ts`, `map-explorer.ts`, `nearby-discovery.test.ts` and `apps/web/src/lib/spatial-images.test.ts`; preserve pre-existing dirty test harness/map styling/lifecycle work and historical completed tracking. No data migration exists. Next: parent reads final tracker/full mirror and owns review of this new candidate; no further source work is identified by the offline checks.
