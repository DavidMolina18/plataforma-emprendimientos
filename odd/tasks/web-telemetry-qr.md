# Web telemetry, period analytics, and printable QR

Status: WEB-TEL-01..05 locally complete after explicitly requested sibling-key/session-ownership correction and fresh verification. No native review lifecycle authorized.
Local: `odd/tasks/web-telemetry-qr.md`. Full mirror: project `plataforma-emprendimientos`, topic `odd/web-telemetry-qr/tasks`, observation #227.

## Objective, scope, and constraints

Collect real public interactions without delaying navigation, show truthful period analytics, and export a printable Dark Void QR card. Raw events are not unique visitors, conversations, or sales.

One writer; application changes only under apps/web, plus web package.json/root pnpm-lock.yaml for explicitly authorized qrcode/@types/qrcode installation and registry access through pnpm --ignore-scripts. Preserve all backend/unrelated dirty work and trackers. No remote sessions/live API/DB, credentials/environment reads, dev servers/builds, commits, native review/capture/correction, or delegates. Parent owns review.

English technical artifacts, existing neutral Spanish UI. About400 authored changed lines per unit is advisory, not a hard cap: retain readable code/tests and disclose honest overage. Keep tests with behavior, update/read back tracker AND full mirror after each unit.

## Original requirements and acceptance

- JSON Blob sendBeacon to existing API_BASE ending `/api/v1/telemetry`; nonblocking keepalive fetch fallback on missing/refused/throwing beacon. Catch serialization/sync/rejected failures; no retries/token, no navigation prevention or dual dispatch after accepted beacon.
- Profile tracker uses useRef StrictMode guard; ref=qr emits qr_scan/source EXACT `qr`; otherwise profile_view/source EXACT `web`. Mutually exclusive: totalViews already includes both.
- WhatsApp and Google/Waze actual anchor activation tracking on real available card/profile/map data. Provider metadata EXACT `google_maps` or `waze`. Opening directions emits nothing. Safe anchors and current focus/propagation remain intact.
- Card WhatsApp only with actual available phone; optional web-local mapping retention allowed. No fake phones, backend projection changes or detail-per-card requests. Nearby projection currently lacks contact.
- Component EXACT `BusinessAnalyticsPanel.tsx`: 7/30/90, default30, EXACTLY FOUR KPI cards: total views (web/QR breakdown INSIDE same card), WhatsApp, directions, conversion. Accessible SVG day chart with hover/focus tooltip and table alternative; no heavy chart dependency.
- Private reads use ID-based owner/ADMIN endpoint, Bearer/no-store; validate envelopes, preserve day labels/order and server summary. Guard period/business/account/token/logout/disposal races, including ignored aborts. Loading/error/empty/real zero differ; never label stale30-day data as7-day.
- Component EXACT `BusinessQrKit.tsx`: target current origin + safely encoded `/emprendimientos/${slug}?ref=qr`; no auth query/hardcoded host. Preview and copy encode identical target.
- Export ENTIRE printable Dark Void CARD composed on canvas1024x1024, NOT bare QR. Name/logo if safely available, opaque high-contrast QR/quiet zone, short displayed URL and EXACT CTA `Escanea para ver novedades y ubicación`. Safe filename, truthful awaited clipboard/download errors and async ownership guards.
- Preserve server profile metadata/notFound/error, gallery, favorites, directions templates, editing/drops and ordinary sharing. Keep legacy gallery analytics contract intact; avoid duplicate unlabeled lifetime/period metrics.

## Verified map and API contracts

CodeGraph used first against existing .codegraph; no init/index/sync. Targeted dashboard read filled capped output.

| Area | Evidence / integration |
|---|---|
| Transport | apps/web/src/lib/api.ts normalizes API_BASE from INTERNAL_API_URL/NEXT_PUBLIC_API_URL/localhost. No web route.ts or rewrites/proxy exists. Use existing direct API boundary. Cross-origin JSON beacon/CORS remains deployed proof, not assumed success. |
| Existing clicks | WhatsAppButton has3 profile anchors; MapExplorer has separate legacy helper call. trackWhatsappClick currently posts old click-whatsapp. New API already mirrors WhatsApp into legacy counter: migrate once, never dual-send. |
| Public cards | BusinessCard has history Link/bookmark/directions, no WhatsApp CTA. CatalogBusiness excludes phone; nearby schema omits it. Only real optional contact can create action. |
| Directions | Shared DirectionsMenu currently takes destination only; add explicit business/source context. Preserve zero-valid finite coordinates/address fallback/ONLINE suppression. Profile currently has no directions. |
| Profile | Async server page, approved business, metadata/notFound/gallery; add client islands only. next.config explicitly reactStrictMode true. |
| Auth/dashboard | AuthContext includes user/token/loading/logout-phase. Dashboard session key retains user/auth/loading only; business-token projection masks stale data before reload. Private siblings have unique business-only keys; controllers replace synchronously by business/token/scope, independent of remounts. |
| Insights | BusinessInsights owns legacy lifetime AnalyticsMetrics AND OwnerGallerySession using /businesses/me/analytics. New period data cannot replace gallery payload. |
| QR/style | Existing dark/cyan tokens sufficient. Dashboard clipboard helper currently reports success without awaiting; new QR copy must be truthful. qrcode absent during preparation. |

Read-only local API, not deployment certification:
- POST `/api/v1/telemetry`: businessId UUID, eventType profile_view|qr_scan|whatsapp_click|directions_click, source trimmed max40/default web, metadata record/default{}; durable insert before exact202 `{success:true}`. Separate limiter; bounded optional legacy WhatsApp after successful insert.
- GET `/api/v1/businesses/:id/analytics?days=7|30|90`: Bearer owner OR ADMIN, private/no-store, default30. Envelope `{success:true,data:{days,summary:{totalViews,totalQrScans,totalWhatsappClicks,totalDirectionsClicks,conversionRate},series:[{day,profile_views,qr_scans,whatsapp_clicks,directions_clicks}]}}`.
- API numbers/order retained. totalViews=profile_views+qr_scans; conversion=(WhatsApp+directions)/max(totalViews,1)*100, rounded one decimal and unclamped. Supplied SQL promises Bogota dates/zero-fill/order; deployment/grants unverified. Do not shift dates or invent missing series.

## TDD, runner, skills, and documentation

TDD OFF: current instruction plus root/web scripts, tracked configuration listing, absent openspec/config.yaml and prior saved-map tracker102-107. Tests required; no fabricated RED/GREEN. Installed API tsx4.23.15 via apps/api/package.json27, Node24.13.0/pnpm12.18.0; web has no test script/local tsx. Borrow installed runner with web tsconfig; no API app import.

Read-only review-mode status: on/global, clone-local unset; independent of TDD and not permission for lifecycle.

Context7 checked `/soldair/node-qrcode` data URL/canvas/PNG/width/margin/color and `/gentleman-programming/gentle-ai` read-only mode status. Future new APIs require documentation first. Actual installed encoding/composition tests required, not only option assertions.

`skill_resolution: paths-injected`: exact work-unit-commits/SKILL.md and cognitive-doc-design/SKILL.md under `C:/Users/Usuario/.config/opencode/skills/` read first during preparation and reread before implementation.

## Stable checklist and rollback

### WEB-TEL-01 — Nonblocking dispatch and profile attribution
- [x] Typed injected helper, JSON Blob beacon/fetch fallback, server-safe import and profile useRef guard.
- [x] Tests exact payload/no token/immediate return/ref attribution/replay/new visit and failure isolation; focused check/typecheck.
Paths: lib/telemetry.ts + test; components/ProfileTelemetry.tsx, profile-telemetry.ts + test; slug page island.
Rollback: these new files/tests and tracker-only page hunk; preserve legacy detail counting.

### WEB-TEL-02 — Real contact/directions activation
- [x] Migrate legacy helper callers once, optional real card contact, explicit menu tracking context and profile directions.
- [x] Test actual anchor handlers/mapping/default navigation, no disclosure event, missing contact, safe siblings/templates and regressions.
Paths: WhatsAppButton, BusinessCard, DirectionsMenu, MapExplorer, CatalogBusiness, api helper, slug page; telemetry-actions.test.tsx.
Rollback: only new contact/directions telemetry integrations/optional type+CTA/tests; original favorites/history/directions remain.

### WEB-TEL-03 — Period analytics
- [x] Validated ID request, guarded range/session controller, BusinessAnalyticsPanel four cards/chart/table, dashboard wiring.
- [x] Test envelope/headers/query/errors, sample46.2/over100/zero/empty/date preservation/races/ownership and gallery regressions.
Reopened: duplicate sibling keys and token-key remount dependence concealed stale initial controller callbacks. Correct all three private widgets to identity-owned controllers, unique business-only sibling keys, and ignored-abort/StrictMode-safe resets without JWT keys.
Paths: lib/business-telemetry.ts + test; components/BusinessAnalyticsPanel.tsx, business-telemetry.ts + test; dashboard/targeted lifetime presentation.
Rollback: new period files/tests/wiring; preserve gallery lifetime payload and OwnerDrops.

### WEB-TEL-04 — Printable QR card
- [x] Parent authorized qrcode/@types/qrcode installation, web manifest/root lockfile and registry access with --ignore-scripts.
- [x] BusinessQrKit and canvas card composer/encoder, exact CTA/name/logo/short URL, truthful copy/export and async guards.
- [x] Test real installed QR encoding, PNG dimensions, complete canvas composition and identity/failure paths.
Paths: lib/business-qr.ts + test; components/BusinessQrKit.tsx; dashboard; authorized dependency files.
Rollback: QR files/tests/wiring and own dependency entries only, not concurrent dependency changes.

### WEB-TEL-05 — Evidence and handoff
- [x] Normalize source before final focused/full web tests/typecheck/whitespace/scope/count checks.
- [x] Record failures/fixes/reruns and runtime limits; preserve backend; sync/read back full tracker/mirror.
Reopened: rerun ordinary functional regressions, all web tests, no-incremental typecheck and whitespace after the focused source correction. Prior receipts below are historical, not certification of this correction.
Rollback: evidence only. No review certification.

## Exact check commands (repository root)

```powershell
# WEB-TEL-01
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/telemetry.test.ts ../web/src/components/profile-telemetry.test.ts ../web/src/lib/business-detail.test.tsx
# WEB-TEL-02
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/telemetry-actions.test.tsx ../web/src/components/product-gallery.test.ts ../web/src/components/DirectionsMenu.test.tsx ../web/src/lib/business-directions.test.ts ../web/src/components/map-explorer.test.ts
# WEB-TEL-03
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-telemetry.test.ts ../web/src/components/business-telemetry.test.tsx ../web/src/components/owner-gallery.test.ts
# WEB-TEL-04
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-qr.test.ts
# Focused ownership correction (WEB-TEL-03/05 reopened, then rechecked)
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-telemetry.test.ts ../web/src/components/business-telemetry.test.tsx ../web/src/components/owner-gallery.test.ts ../web/src/components/owner-drops.test.ts ../web/src/components/owner-session.test.ts
# Full web including scripts/new tests
$webTests = @(Get-ChildItem apps/web/src,apps/web/scripts -Recurse -File | Where-Object { $_.Name -match '\.test\.tsx?$' } | ForEach-Object { $_.FullName })
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test @webTests
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
git diff --stat -- apps/web pnpm-lock.yaml odd/tasks/web-telemetry-qr.md
git diff --numstat -- apps/web pnpm-lock.yaml
git status --short
# Each new authored file, expected difference exit1 without whitespace diagnostics:
git diff --no-index --check -- NUL odd/tasks/web-telemetry-qr.md
```

Authorized dependency commands: `pnpm.cmd --filter @plataforma/web add qrcode --ignore-scripts`; `pnpm.cmd --filter @plataforma/web add -D @types/qrcode --ignore-scripts`.

## Receipts and limits

Preparation: five existing focused suites34/34 passed, no-incremental web typecheck and tracked whitespace exit0; no telemetry implementation or full-suite claim. Tracker no-index check expected1/no whitespace diagnostics, LF/CRLF advisories only. Discovery #226; full initial mirror #227 read back.

Preserved initial backend dirty paths: apps/api/src/index.ts, business.analytics.ts, business.routes.ts; untracked business.telemetry.ts/test, modules/telemetry/, odd/tasks/business-telemetry-api.md.

Browser hydration/StrictMode, navigation, focus/tooltip, real clipboard/download/physical scan/CORS and deployed auth/SQL remain unverified unless explicitly exercised. Injected hosts/static markup are not browser proof. No application changes before parent reconciliation; now authorized to proceed sequentially.

WEB-TEL-01: exact focused command11/11 passed, exit0; no-incremental web typecheck exit0. No failing run/RED claim. Injected Blob/fetch/ref lifecycle tests cover immediate return, JSON, failure isolation and same-mounted-ref replay/new visit; actual React/browser replay remains unverified. React Context7 served current docs (version19 unavailable); MDN Blob/clipboard/CORS docs checked. Track-only effect has no persistent subscription to clean up; useRef guard is explicitly requested for this irreversible best-effort event. Backend untouched.

WEB-TEL-02: exact five-suite focused command28/28 passed, exit0; no-incremental web typecheck exit0. No failing run. Actual exported anchor elements/handlers verify google_maps/waze mapping, no navigation prevention, safe attributes, card sibling placement, real optional phone and rejected-transport isolation; existing map/directions/gallery regressions passed. Profile directions added; three profile WhatsApp anchors preserved. Map uses map source. Compatibility helper now sends only new telemetry; no dual legacy call. Nearby contact projection remains absent, deliberately no fake/fetch workaround. Browser launches/focus remain unverified.

WEB-TEL-03: exact three-suite focused command19/19 passed, exit0; no-incremental web typecheck exit0, no failing run. Injected real request/controller plus actual SVG target handlers/static markup cover exact range/Bearer/no-store, auth/malformed responses, returned order/date labels/server46.2/unclamped rates, clearing stale ranges, ignored aborts, logout ownership, disposal/restart and four-card breakdown/tooltip/table. Dashboard keys new private panel by business/token inside existing identity-keyed session. Gallery payload/controller remains unchanged; only dashboard hides old duplicate lifetime KPI presentation, default legacy component remains compatible. Browser focus/hydration and live authorization not certified.

WEB-TEL-04: authorized install commands both exit0, qrcode1.5.4/@types/qrcode1.5.6; scripts suppressed, no other requested package. Web manifest+root lockfile228 added lines. Exact focused QR command6/6 passed and nonincremental typecheck exit0, no failing run. Real installed encoder emits PNG608x608 for inner QR; injected canvas records full1024x1024 dark card composition including optional logo/name/quiet-zone/CTA/short URL and PNG serialization. This is NOT native browser rasterization/decoding/physical scan proof. Controller tests cover generation/replay/disposal, exact copy target, awaited denial/success and download failure. MDN canvas/image/download/clipboard docs checked. Optional CORS-clean logo bounded3s, failure/taint falls back to card without logo; required QR/export failures remain explicit.

WEB-TEL-05 final foreground verification AFTER last source edits: all four exact focused commands above passed11/11,28/28,19/19,7/7 (exit0 each). Added safe-logo regression rejects embedded credentials/unsafe schemes/insecure remote HTTP without image traffic; optional logo draw/serialization failure retries composition without logo. Earlier full run228/228 passed; after this refinement final37-file full web command passed229/229, zero failed/cancelled/skipped/todo. Typecheck and tracked whitespace exit0. No failing test/typecheck run or fix-to-green/RED claim occurred.

Normalization: new/changed source was patch-normalized before final checks (LF/terminal newline/no trailing whitespace); no configured formatter or mutating normalizer was invented. Every14 new web files passed no-index whitespace checks (expected difference exit1, LF/CRLF advisories only). Scope/status/diff inspection confirms only authorized web files, dependency manifest/root lockfile and this tracker changed by this writer; existing backend/unrelated tracker work preserved. No generated source/build output was added.

Final size:12 tracked web/lock paths285 additions+28 deletions, plus14 new web files856 lines =1169 changed lines including226 generated lockfile lines; tracker additional. WEB-TEL-04 alone has361 new QR source/test/component lines plus228 dependency manifest/lock lines and2 dashboard wiring lines, about591 including lockfile: advisory overage retained without compressing/omitting tests. Other behavior units remain cohesive with tests; no commits created.

Actual new files: components/BusinessAnalyticsPanel.tsx, BusinessQrKit.tsx, ProfileTelemetry.tsx, business-telemetry.ts, business-telemetry.test.tsx, profile-telemetry.ts, profile-telemetry.test.ts, telemetry-actions.test.tsx; lib/telemetry.ts/test, business-telemetry.ts/test, business-qr.ts/test. Modified existing web paths: dashboard/profile pages, BusinessCard, BusinessInsights, DirectionsMenu, MapExplorer, WhatsAppButton, product-gallery.test.ts, lib/api.ts, types/business.ts, package.json; root pnpm-lock.yaml.

Final implementation respects exact four-card KPI layout, google_maps/waze metadata, useRef QR/web attribution and ENTIRE printable card1024 PNG. Runtime evidence is real installed QR encoding plus injected transport/controller/canvas and actual handler/static markup tests. Native browser rasterization/QR decoding/physical scan, real clipboard/download/navigation, visual/focus/hydration/StrictMode and cross-origin/deployed API behavior remain NOT RUN. Parent owns native review; no review/capture/correction, commits, dev servers, builds, remote sessions, live API/DB, credential/environment reads occurred. Full mirror #227 synchronized and read back for parent handoff; discoveries #229/#230/#231.

## Focused ownership correction — WEB-TEL-03/05

Reason for reopening: the original dashboard gave Analytics and Insights identical JWT-containing sibling keys. Singleton controllers captured initial credentials, and Drops used an internal JWT-keyed remount. Those historical WEB-TEL-03 ownership/key claims above are superseded by this correction, not a new feature tracker.

- Dashboard now uses EXACT `analytics-${business.id}`, `insights-${business.id}`, `drops-${business.id}` keys. Its outer session key excludes JWT; the existing business request generation/abort flow remains, with a token projection gate hiding prior data until reload.
- Shared `owner-session.ts` selects a fresh controller synchronously during render when business/token/scope changes. Constructors are inert; effect setup starts requests, cleanup disposes the old owner. No token-key dependency. Gallery factory rebuilds all credential-capturing callbacks; cancelled ownership checks cannot launch a follow-up analytics read. Gallery/Drop drafts reset before commit.
- Drops now exposes stable snapshots/subscriptions and restartable setup, retaining generation guards for old reads/writes and notifications. Approval changes replace its owner; period controller also replaces its captured logout-phase accessor if needed.
- Regression evidence: seven new tests cover exact unique keys/no JWT keys, stable selection and token/business/scope replacement, new period/gallery/Drop credentials, late ignored-abort results, cancelled gallery follow-up reads, replay and external-store unsubscribe behavior. Existing gallery source assertion now requires business-only keys.

Files in this correction only: `apps/web/src/app/dashboard/page.tsx`; components `BusinessAnalyticsPanel.tsx`, `BusinessInsights.tsx`, `OwnerDrops.tsx`, `business-telemetry.ts`, `owner-gallery.ts`, `owner-gallery.test.ts`, `owner-drops.ts`, new `owner-session.ts` and `owner-session.test.ts`; this existing tracker/full mirror #227. Prior feature/backend/dependency work preserved; no installs or auth-provider rewrite.

Verification: final focused five-file command above passed34/34; final full command passed236/236 across38 test files, zero failed/cancelled/skipped/todo; no-incremental web typecheck exit0; `git diff --check` exit0 with LF/CRLF advisories only. Earlier correction runs passed33/33 focused and235/235 full before adding external-store subscription coverage. No failing run or RED/GREEN claim.

Runtime harness: actual offline owner selection plus injected request/controllers, read/write settlements, aborts, subscriptions and setup/cleanup/setup; source/static checks pin JSX wiring. Mounted React/browser auth changes, file picker, hydration and actual StrictMode rendering remain NOT RUN (no DOM harness installed; no installs/services authorized). Live API/credentials/deployment remain untested.

Rollback boundary: remove only this ownership-correction wiring/helper/test and restore prior owner/session lifecycle hunks in the named files; preserve all telemetry/QR feature work, backend and dependency changes. About400 lines remains advisory: cohesive ownership fix plus regressions retained without code compression or commits.

`skill_resolution: paths-injected`: exact work-unit-commits/SKILL.md read before work; exact cognitive-doc-design/SKILL.md read before tracker edits. TDD remains OFF; ordinary functional checks performed. Native review lifecycle, commits, installs, services, remote/live API and credential access were not invoked.
