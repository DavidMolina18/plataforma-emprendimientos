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
