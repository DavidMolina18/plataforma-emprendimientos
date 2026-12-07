# Deliver locally evaluated business hours in the web app

Status: COMPLETE. All OH-WEB-01..05 authorized units implemented and verified locally; no commits or remote operations.
Parent must read this complete tracker and its complete Engram mirror before authorizing a writer.
Project: `plataforma-emprendimientos`. Mirror topic: `odd/web-business-hours/tasks`.

## Objective and authorization

Show truthful Bogota opening status, weekly hours, a local open-now discovery filter, and an owner hours editor in `apps/web`.
Authorized eventual source boundary: `apps/web` only, plus this task file/full mirror.
Preserve existing dirty telemetry, gallery, API hours, shared types, auth and SQL changes; never revert entire dirty files.
No shared/API/SQL edits, dependencies, installs, live DB, environment/credential reads, remote work, commits, SDD/native review, dev servers or services.
Use mocked ephemeral harnesses only. Technical artifacts are English; extend existing Spanish UI.
TDD is off, not tests off: parent session direction and `odd/tasks/business-opening-hours-api.md:11,86` record this.
Neither `openspec/config.yaml` nor `odd/config.yaml` exists. Existing installed API tsx runs web tests with web tsconfig.
The 400-line work-unit target is advisory: retain readable code/tests; report honest overages instead of compressing.

## Verified preparation contract and source map

| Boundary | Evidence / required integration |
|---|---|
| API validation | Read-only verified `business.hours.ts`: nullable object; optional mon..sun; each array 0..2 `{open,close}`; strict HH:mm 00:00..23:59; unequal endpoints. Overlap, overnight and unsorted slots valid. Unknown keys stripped. |
| API mutation | `PUT /api/v1/businesses/:id/hours`, Bearer auth, JSON `{opening_hours: object-or-null}`; 200 `{success:true,data:{opening_hours:persistedValue}}`. No business ID or full business in success data. Exact id+owner UPDATE, nonowner/unknown 404, no admin override. |
| Null and clearing | `null` removes published hours. `{}` is a valid empty schedule, not a substitute response or a reason to manufacture defaults. Missing PUT property invalid; omitted PATCH property preserves existing hours. |
| Read fields | API tracker confirms detail/catalog/me and raw spatial passthrough; deployed DB/RPC state is user-reported, not independently checked. Frontend must independently preserve optional `opening_hours` and nullable/optional `is_open_now`. |
| Web types | `types/business.ts`: Business and CatalogBusiness currently omit hours. Extend locally; do not regenerate shared. |
| Owner/detail | `lib/api.ts`: moderationBusinessSchema feeds me/location/admin and publicBusinessSchema. Both currently strip hours. Catalog currently raw-casts JSON and retains runtime fields but has no hours typing. |
| Spatial parsers | `lib/map-businesses.ts`, `nearby-businesses.ts` strip unknown fields. `nearbyMapRows` explicitly reconstructs rows and must propagate hours/state. Never trust RPC is_open_now to filter or badge. |
| Presentation | `components/BusinessCard.tsx` is client; add discreet pill near category/distance without obscuring DropBadge/bookmark. MapExplorer selected popup and online rail need same evaluator. |
| Profile | `app/emprendimientos/[slug]/page.tsx` is async server-rendered; place client hours boundary near location/directions around lines 163..190 and weekly list nearby. Do not independently evaluate Date during server and hydration renders. |
| Discovery | CatalogExplorer uses catalogDiscoveryRows -> dropRows -> savedBusinesses. Maintain nearby membership/distance order and online category/search composition; filter only the resulting local rows. |
| Native map | `map-explorer-map.ts`: rawState -> applyState -> source/pins/publication; setSaved is local and does not request or move camera. setFilters schedules a request. MapExplorer category/search/drop effect also clears selected. Open-only needs its own setter/effect, not that path. |
| Time | `use-drop-clock.ts` starts null on server/first client. `watchDropClock` already publishes at mount/minute/focus/pageshow/visibility and disposes. Reuse lifecycle rather than add independent clocks everywhere; exact next minute boundary may need tightening for hours. |
| Owner lifecycle | owner-session.ts render-pure identity selection handles token/business/scope changes. owner-gallery.ts provides abort+epoch+generation+write-lock pattern. No credentials in React keys. |
| Dashboard | dashboard/page.tsx remounts on auth ownership change, uses request generation/abort, businessToken guard, loadBusiness callback and current setBusiness state. Add unique business-only widget key; apply persisted hours to current business only, then reload safely without overwriting another active identity. |

CodeGraph was consulted first. Its cross-conversation "already sent" omissions required targeted raw reads; partial excerpts were supplemented only for missing details.
Exact requested skills were read from `C:/Users/Usuario/.config/opencode/skills/{work-unit-commits,cognitive-doc-design}/SKILL.md`.

## Scheduling and UI acceptance semantics

- Pure `lib/business-hours.ts`: `evaluateBusinessHours(openingHours, now = new Date())`, no browser/global clock side effects.
- Extract weekday/hour/minute using `Intl.DateTimeFormat('en-US', {timeZone:'America/Bogota', ...})` and formatToParts. Use h23 for midnight; no host getDay/getHours or fixed UTC offset.
- Return at least `hasSchedule`, `isOpen`, Spanish `badgeText`, and Monday-Sunday formatted weekly rows with current-day metadata. Make detailed row/type names explicit in implementation tests.
- Unknown/missing/null/invalid schedules and `{}`: no published schedule (`hasSchedule:false`, `isOpen:false`), no invented open/closed assertion; hide public pill or show neutral "Horario no disponible" on expanded profile.
- Explicit known day keys with empty arrays (including all seven closed): configured schedule, closed; absent days are closed only within a valid nonempty schedule. No next opening when none exists.
- API-invalid root/day/time/equal endpoint/>2 slots makes the schedule unavailable, not a partially repaired opening assertion. Read metadata can fall back to unavailable without rejecting an otherwise valid legacy business. Writes strictly validate.
- Opening inclusive, closing exclusive. A slot ending before opening crosses into next day; inspect previous day, including Sunday -> Monday.
- Split gaps are closed. Sort/merge overlapping or touching intervals for status and continuous closing label only; preserve editable loaded slot order and original values.
- Repeat weekly intervals across adjacent weeks to handle overnight and week wrap. An always-continuous recurring week must not invent a finite close; use truthful open text.
- Spanish 12-hour display: midnight 12:00 a. m., noon 12:00 p. m.; show active closing, or next opening today/tomorrow/named day. Include tomorrow/day qualifier for overnight close when needed.
- Public pill: emerald open, neutral closed, textual status not color alone; pulse only with motion-safe, no forced motion for reduced-motion users.
- Open-now control "Abiertos ahora" next to Drops/Guardados; use local evaluator for grid, physical pins/rail, nearby and online. Missing schedules excluded while filter active. RPC true/false/null cannot override evaluator.
- Preserve native map instance, camera, requests and unaffected selection on toggle/tick; if selected row becomes excluded, close that selection deliberately. Do not refetch on local toggle/time changes.
- Editor: seven day toggles and time inputs; max two slots, add/remove split, copy Monday to Tuesday-Friday only, reset to last loaded/confirmed values.
- Disabled day serializes no hidden invalid slots. Re-enabling must not expose undefined times; explicit editable blanks/defaults require validation and must not become fabricated persisted hours.
- Separate explicit "Quitar horario" -> null from configured all-closed schedule. Reset is local; nothing claims success before validated persisted response. Preserve loaded null vs {} on untouched reset.
- Owner reload errors, malformed success, rejected/ignored-abort writes, credential rotation, business switch, unmount and replay cannot leak draft/notices or update a newer dashboard business.
- Confirmed save and failed refresh are separate states ("guardado; no se pudo actualizar" if applicable), not false success/failure. Network-ambiguous mutation must require refresh before retry.

## Stable work units (authorized sequential delivery)

### OH-WEB-01 — Pure schedule contract and evaluator

Objective: local types/schema and deterministic evaluator with behavior tests.
Scope: new lib/business-hours.ts and tests; only necessary local type additions.
- [x] Verify normal, split, inclusive/exclusive boundaries, overnight/previous-day/Sun-Mon, gaps, overlaps/touching, continuous-week, weekly wrap and invalid/no schedule cases.
- [x] Test host timezone independence, Bogota midnight/noon and Spanish labels plus weekly Monday-Sunday order.
Checks: focused evaluator test, web typecheck. Runtime: N/A, pure deterministic function.
Rollback: remove evaluator/types/tests before consumers; no unrelated dirty changes.

### OH-WEB-02 — Preserve hours through frontend transports

Objective: every existing read surface retains optional metadata and PUT has exact narrow contract.
Scope: api.ts, map-businesses.ts, nearby-businesses.ts, types/business.ts and focused transport tests.
- [x] Local reusable read metadata shape; me/detail/catalog/map/nearby including nearbyMapRows retain object/null/{}/absence and true/false/null without Boolean coercion.
- [x] Exact-owner JSON PUT helper: encoded selected ID, Bearer, Content-Type, abort signal, validated persisted-only response; no synthesized full business.
- [x] Cover auth/403/404/validation/server/network/malformed responses without live services; avoid widening mutation error copy to image-specific messages.
Checks: metadata/transport tests plus existing spatial-images/business-drops/business-location tests.
Rollback: remove only hours schema/type/helper additions; retain preexisting owner/gallery transports.

### OH-WEB-03 — Honest status surfaces and local open-now discovery

Objective: consistent badge/weekly display and filter parity without lifecycle regressions.
Scope: small reusable hours UI/clock bridge, BusinessCard, MapExplorer, CatalogExplorer, native map adapter and profile.
- [x] Null initial time for hydration, current-day weekly highlighting, status refresh after minute/background restoration; reduced-motion safe badge.
- [x] Local open-only setter republish raw map state; avoid setFilters requests, remounts/camera movement or unconditional selection clearing.
- [x] Grid/online/nearby/pins same local predicate; preserve saved/drop/category/search/radius order and existing telemetry/contacts.
- [x] Injected native-map harness asserts source/pins/retained marker updates, selection policy, zero new requests/camera changes on toggle/time transition.
Checks: new local filter/UI tests and existing map-drops/saved-discovery/map-lifecycle/nearby suites.
Rollback: remove open-now UI/setter and hours render boundaries, retaining existing map/drop/favorite behavior.

### OH-WEB-04 — Owner editor and dashboard synchronization

Objective: validated seven-day editing with truthful persistence feedback and identity safety.
Scope: BusinessHoursEditor, pure editor/controller helpers/tests, dashboard integration and existing API helper.
- [x] Seven toggles, max-two split/removal, Monday weekdays copy, loaded reset, explicit null clearing, valid all-closed save.
- [x] Synchronous write lock + abort/epoch/generation; no stale success, token keys or mount-time requests in constructors.
- [x] Persisted response updates current matching dashboard business and preview; guarded reload callback retains separate refresh error.
- [x] Tests cover 401/403/404/malformed/network ambiguity, duplicate clicks, disabled-day validation, business/token rotation and ignored-abort late read/write.
Checks: mocked editor/controller transport harness, static markup checks and owner-session regressions.
Rollback: remove only new editor/controller/widget callbacks, leaving existing gallery/telemetry and loadBusiness behavior intact.

### OH-WEB-05 — Isolated verification and final handoff

Objective: execute exact checks, inspect source-only scope and reconcile tracker/full mirror.
- [x] Record focused/regression totals, typecheck and diff check; no production/browser/live DB claim.
- [x] Record runtime mocked native session/editor evidence and limitations; include exact files/rollback boundaries and honest authored line count.
- [x] Re-read full tracker/mirror, update status and preserve all existing dirty work.
Rollback: documentation-only verification unit; remove feature by the above consumer-first boundaries.

## Exact commands and current evidence

Run from repository root; no install required.

```powershell
# Preparation baseline: executed, 17/17 pass, no skips/failures, exit 0.
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-drops.test.ts ../web/src/components/map-drops.test.ts ../web/src/components/saved-discovery.test.ts ../web/src/components/owner-session.test.ts
# Preparation baseline: executed, exit 0.
pnpm.cmd --filter @plataforma/web typecheck
# Planned after implementation, filenames created by the units:
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-hours.test.ts ../web/src/lib/business-hours-api.test.ts ../web/src/components/business-hours-discovery.test.ts ../web/src/components/business-hours-editor.test.ts
pnpm.cmd --filter @plataforma/web typecheck
git diff --check
```

Before broad web regression tests, inspect imports for API env side effects. Existing API legacy suites need an external require-cache env stub; never import API app entrypoint or read real .env. The four executed web baseline suites did not need that stub.
Context7 MDN `/mdn/content` checked Intl timeZone/hourCycle/formatToParts. Local Node probe confirms 2026-12-07T05:00Z -> Mon 00:00 and 07:00Z -> Mon 02:00 with explicit Bogota/h23.
No new React/Next APIs are planned; reuse existing lifecycle/client boundary patterns. Any new APIs require current Context7 lookup before code.

## Unresolved decisions

No blocking product decision identified: null clearing, explicit closed days, unavailable hours and local-only authority are specified above without assuming deployed DB behavior.
Parent authorized all five units. Recovery preserved local source/progress and synchronized stale mirror #269 before further source writes.

## Implementation receipts

- OH-WEB-01 complete: pure evaluator/schema and seven focused tests pass (7/7, exit 0); non-incremental web typecheck exit 0. Runtime N/A: pure evaluation. No fixed offsets, host date access or RPC authority; cyclic interval merging handles full continuous weeks.
- OH-WEB-02 complete: metadata/PUT plus existing spatial-images/drop/location tests 19/19 pass, non-incremental typecheck exit 0. Initial 18/19 exposed undefined-key shape drift in nearby conversion; conditional spreads fixed it without weakening tests. Mocked fetch verifies exact JSON/auth/abort/response/errors; no service.
- OH-WEB-03 complete: focused discovery/UI tests 4/4 pass; exact emerald/neutral classes, server-null boundary, weekly today highlight, minute/restoration clock, local grid/online/nearby/pin parity. Injected native session observes one map, no new requests/camera changes, retained open marker/selection, closed-time removal and listener cleanup. Profile, card, popup and online rail are wired. Existing shared clock now targets exact minute boundaries; its expiry regression expectation was updated from 60000 to 59900 after restoration at minute+100ms, retaining exact expiry checks.
- OH-WEB-04 complete: editor/controller tests 16/16 pass, covering blank validation, disabled-day serialization, split/copy/reset, null/all-closed, duplicate lock, persisted-only feedback, failed refresh, HTTP failures/network ambiguity, ignored-abort reads/writes and identity replacement. Dashboard uses a unique business-only key and matching ID/token callback; confirmed hours update preview immediately, then controller re-reads the exact owned business independently of global dashboard loading. No new React APIs.
- Recovery checks: four focused suites 30/30 pass. Focused plus map/drop/saved/nearby/location/owner-session/spatial regressions 81/81 pass, no skips/failures; non-incremental web tsc exit 0; git diff --check exit 0 (existing LF/CRLF warnings only). First broad run was 268/269 because the inherited shared-clock regression assumed relative 60s; corrected expectation documents the deliberately aligned minute contract. Full rerun pending OH-WEB-05.
- OH-WEB-05 complete: final all-web run including scripts 269/269 pass, zero failures/skips/cancellations, exit 0. Final non-incremental typecheck and diff check exit 0. No source changes after those checks. Earlier nearby regression (41/42) was only a source-regex assumption about adjacent JSX props; retained original businesses/dropsOnly/nearby order and subsequent 81/81 plus 269/269 runs confirm recovery without weakening that test.

## Final verification and review path

```powershell
# Focused hours suites: 30/30; the broader focused command below: 81/81.
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-hours.test.ts ../web/src/lib/business-hours-api.test.ts ../web/src/components/business-hours-discovery.test.ts ../web/src/components/business-hours-editor.test.ts ../web/src/components/map-drops.test.ts ../web/src/components/saved-discovery.test.ts ../web/src/components/map-lifecycle.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/owner-session.test.ts ../web/src/components/business-location.integration.test.ts ../web/src/lib/business-drops.test.ts ../web/src/lib/spatial-images.test.ts
# All web tests including asset scripts: 269/269.
$webTests = @(Get-ChildItem apps/web/src,apps/web/scripts -Recurse -File | Where-Object { $_.Name -match '\.test\.tsx?$' } | ForEach-Object { $_.FullName })
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test @webTests
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

Review/rollback in consumer-first order:

1. OH-WEB-04: `components/BusinessHoursEditor.tsx`, `business-hours-editor.ts`, `business-hours-editor.test.ts` and only the hours import/ref/widget in `app/dashboard/page.tsx`. Keep telemetry/gallery/drop integrations.
2. OH-WEB-03: `components/BusinessHours.tsx`, `business-hours-discovery.test.ts`; hours-only additions in `BusinessCard.tsx`, `CatalogExplorer.tsx`, `MapExplorer.tsx`, `map-explorer-map.ts`, `app/emprendimientos/[slug]/page.tsx`; aligned-minute change in `lib/business-drops.ts` and its single regression expectation.
3. OH-WEB-02: hours-only fields/helper in `lib/api.ts`, `map-businesses.ts`, `nearby-businesses.ts`, `types/business.ts`; `lib/business-hours-api.test.ts`.
4. OH-WEB-01: `lib/business-hours.ts`, `business-hours.test.ts` and local hours types after removing consumers.

Authored-size accounting: eight dedicated hours files total 875 lines (including tests). Their twelve touched integration files have 147 additions+deletions against HEAD, so the complete selected-source snapshot is 1,022 changed lines. The 147 includes preexisting telemetry/contact edits and is an honest upper bound, not attribution of those edits to hours. Tracker documentation is additional. No minification, omitted tests, commits or destructive cleanup to meet the advisory 400-line target.

Limitations: tests execute real evaluator/controller/native-adapter paths with mocked browser/map/network dependencies and static UI markup. No real browser hydration/click-through, rendered screenshot, native WebGL, live database/RPC, deployed API or production build was exercised. No environment credentials were read. Existing API/shared/SQL/package/lockfile and other dirty feature work were preserved; this recovery wrote only hours-scoped web files and this tracker/full mirror. Skill resolution: both exact requested SKILL.md files read before repository exploration.
