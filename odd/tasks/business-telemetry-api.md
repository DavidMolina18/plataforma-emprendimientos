# Business telemetry API

Status: TEL-01/TEL-02/TEL-03 locally complete; parent-owned native review pending. Parent read and reconciled the preparation tracker/full mirror #220, then explicitly authorized sequential implementation after supplying schema contracts.
Local locator: `odd/tasks/business-telemetry-api.md`.
Full mirror: Engram project `plataforma-emprendimientos`, topic `odd/business-telemetry-api/tasks`, observation #220.

## Objective and authorization

Collect durable raw public interactions and provide owner/ADMIN period analytics. Lifetime legacy views/clicks alone cannot provide this four-event period report. Raw events are not unique visitors, conversations, or sales.

One writer; application changes only in `apps/api`, plus this tracker/full mirror. Preserve favorites API/frontend, all prior trackers and pending native reviews. No frontend/shared/SQL/DB/config/dependency/lockfile/environment/credentials changes, installs, builds, services, live API, remotes, commits, SDD, native review, or delegation. Isolated offline loopback mocked tests are authorized.

English technical artifacts; existing error conventions. Approximately 400 authored added/deleted lines per task is advisory, not a cap; preserve tests/readability and report overages.

## Evidence and resolved schema handoff

- CodeGraph used first against existing `.codegraph`. Entry point `apps/api/src/index.ts` mounts routers before errors and starts listening; tests must mount routers without importing that entry point.
- Existing `business.routes.ts` exposes `/me/analytics`, not `/:id/analytics`. Web `lib/api.ts`, owner gallery and BusinessInsights consume legacy lifetime views/clicks/gallery. Preserve these contracts and frontend; new route is additive.
- Auth separates `getSupabaseAuthAdmin().auth.getUser` from DB profile reads through `getSupabaseDbAdmin`. Use DB admin for all persistence/RPC. Reuse UUID params validation and private/no-store middleware before authentication.
- Existing owner guards exclude ADMIN and cannot be reused unchanged for new owner-OR-ADMIN analytics.
- `createClickLimiter` uses socket remoteAddress: 30/sender/minute, 600/process/minute, 2,000 sender cap, expiring entries, fail-closed capacity, Retry-After 60. Separate telemetry instance; no forwarded-header trust/global proxy change. Limits and memory are per-process; proxies can collapse clients.
- SQL 0002 declares raw `whatsapp_clicks(id,business_id,created_at)` with service_role SELECT only. Existing privileged `record_whatsapp_click({target_business})` performs APPROVED-only inserts. Use this known RPC best-effort, never direct insert/increment.
- Local repo has no new table/RPC declarations. Parent supplied the authoritative contract below; it is not remotely verified, and SQL execution/grants/deployment are not certified.
- `business_telemetry_events`: UUID id/server default; required business_id FK/cascade; event_type four-value text; source text default web; metadata jsonb default {}; created_at server timestamp default. Insert only business_id/event_type/source/metadata. No APPROVED gate beyond existing FK is requested.
- `get_business_telemetry(p_business_id uuid,p_days int default 30)` returns TABLE(day date,profile_views bigint,qr_scans bigint,whatsapp_clicks bigint,directions_clicks bigint). Bogota date range includes current day and preceding days-1, zero-filled, ordered day ASC. Consume returned order; no local rebucketing/invented series.
- Convert number/string counters using Number; require finite nonnegative integers; reject null/garbage/malformed response. Empty [] gives empty series/zero summary; null is invalid.
- Compatibility policy resolved: main insert must succeed first; WhatsApp legacy wait maximum 250ms, abortable RPC plus bounded race, clear timers/observe rejections, no retries/queue/guaranteed drain.
- Zod 4 installed: documented type-safe metadata equivalent `z.record(z.string(),z.unknown())`. Context7 checked Zod record and Supabase/PostgREST RPC abortSignal; supplied SQL COUNT spelling is not altered or execution-verified.

## Exact contracts and acceptance

Public `POST /api/v1/telemetry`: UUID businessId, enum profile_view/qr_scan/whatsapp_click/directions_click, trimmed source max40 optional/default web (empty allowed), metadata record optional/default {}. Await main durable insert before exact `202 {success:true}`; ordinary main failures, never fake success. WhatsApp compatibility only after main success; all compatibility failures must preserve accepted main response.

Protected `GET /api/v1/businesses/:id/analytics`: no-store before bearer auth; UUID id; days coerce/int/allow7,30,90/default30; scoped business existence, owner OR ADMIN, no status gate; deny stranger before RPC. Call get_business_telemetry with p_business_id and p_days.

Exact response: `{success:true,data:{days,summary:{totalViews,totalQrScans,totalWhatsappClicks,totalDirectionsClicks,conversionRate},series:[{day,profile_views,qr_scans,whatsapp_clicks,directions_clicks}]}}`. Numeric series retains row order and key names.

Sum profile_views+qr_scans for totalViews; sum each other counter. Conversion = Math.round(((sumWhatsapp+sumDirections)/Math.max(totalViews,1))*1000)/10; no clamp. Supplied sample rows (14/3/5/2 and 8/1/4/1) yield views26/qr4/WhatsApp9/directions3/conversion46.2. RPC/malformed data errors are not fabricated zero success.

## TDD mode and checks

TDD **off**, ordinary checks; tests remain with each behavior. Sources: root/API scripts, API tsconfig and tracked config listing have no enablement; openspec/config.yaml absent; favorites-api.md:44-51 and nearby-businesses-endpoint.md:32 record off. Existing tests do not enable TDD. Runner: installed API `tsx --test` and `node:test`.

From repository root:

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/telemetry/telemetry.test.ts src/modules/business/business.telemetry.test.ts src/modules/business/business.engagement.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.engagement.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.nearby.test.ts src/modules/business/business.drops.test.ts src/modules/favorites/favorites.test.ts src/modules/search/search.test.ts src/modules/telemetry/telemetry.test.ts src/modules/business/business.telemetry.test.ts
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
git diff --check
git diff --numstat -- apps/api
git status --short
```

Check untracked authored files with `git diff --no-index --check -- NUL <file>` and count their lines separately. Do not run live `src/scripts/test-endpoints.ts`.

## TEL-01 — Durable ingestion and bounded compatibility

State: locally complete; schema/eligibility/timeout blockers resolved by explicit parent handoff.
- [x] Add API-local typed table/RPC boundary, ingestion schema/handler/router/mount and separate limiter instance.
- [x] Test all events/defaults/bounds/invalid input, exact payload, durable-main delay/failure/throw, compatibility false/missing/rejected/hanging/late failure and no legacy on other events/main failure.
- [x] Test clock-injected sender/global/capacity/expiry and forwarded-header spoofing; run focused suite and typecheck before completion.
Rollback: only new telemetry module/tests and mount/export hunks. Runtime proof: isolated injected router tests only.

## TEL-02 — Authorized period analytics

State: locally complete; actual supplied row contract resolves former schema blocker.
- [x] Add private owner/ADMIN analytics with UUID/days validation; retain `/me/analytics`.
- [x] Validate numeric series without rebucketing; exact totals/rounding; ordinary RPC/malformed-data errors.
- [x] Test auth/owner/admin/stranger/notfound/ordering, UUID/days, sample/empty/zero/string/decimal/malformed cases; run focused suite and typecheck.
Rollback: only new business telemetry handler/test and route hunks; never legacy analytics/gallery/favorites.

## TEL-03 — Consolidate local evidence

State: locally complete; depends on TEL-01/TEL-02, whose tests are not deferred.
- [x] Run exact focused/full API tests, typecheck, tracked/untracked whitespace/status/count checks; record observed failures/fixes/reruns.
- [x] Check scope/mount/cache/error/timeout/legacy regression boundaries; disclose unavailable live DB/proxy/schema deployment proof.
- [x] Update full tracker/mirror after each unit and read both; parent owns native review.
Rollback: evidence only; no review certification.

## Receipts and limitations

TEL-03 final foreground verification, after all source mutations: exact focused command51/51 passed; exact nine-file command130/130 passed; API typecheck no diagnostics. All exit0, zero failed/cancelled/skipped/todo. No failing run or fix cycle occurred. Legacy injected failure diagnostics remain expected test output. Both new suites use real router/controller loopback boundaries with injected DB/auth; no live Supabase or application entrypoint/service.

`git diff --check` exit0; each of five untracked API files and this tracker checked with no-index whitespace check: expected difference exit1, no whitespace errors (LF/CRLF advisories only). Tracked numstat11 additions+3 deletions; five new API files585 additions; total599 authored API lines. Eight API files changed/created plus this tracker; no frontend/shared/SQL/config/lockfile/favorites/other tracker changes. TEL-03 adds evidence only.

Current-source CodeGraph and tracked diff inspection confirm telemetry mount before error middleware, additive protected route, private cache middleware before auth, scoped authorization before RPC, awaited main insert and bounded optional legacy behavior. Context7 also checked native timer cleanup: configured250ms deadline is not an exact wall-clock SLA under event-loop scheduling. Final hanging-request case completed in about268ms; deadline abort plus race returned despite an abort-ignoring mock, with late rejection observed.

Pending external proof: actual table/RPC availability and grants, FK/durable database semantics, Bogota SQL aggregation/zero-fill/order, deployed proxy/IP behavior and distributed abuse controls. User-supplied SQL was not modified or executed. No migration, build, live request, browser check, remote operation, commit, or native review occurred. No automatic background draining or eventual legacy delivery is promised.

TEL-02: exact three-file focused command above passed 51/51 (21 new + 30 legacy), exit0; API nonincremental typecheck passed, exit0. First run passed; no failing fix/rerun or RED claim. Actual owner/admin/stranger/404/cache and before-RPC ordering exercised through real business router with injected auth/DB. Sample46.2, string decoding, returned reverse order preservation, zero/empty, over100, decimal rounding, malformed counter/envelope and transport failures tested. Legacy `/me/analytics` remains covered by unchanged engagement suite.

TEL-02 size: 270 authored lines (56 handler, 211 tests, 3 route additions). Cumulative API size599 lines; both behavior units remain coherent with tests and no code compression.

TEL-01: `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/telemetry/telemetry.test.ts src/modules/business/business.engagement.test.ts` passed 40/40 (10 new + 30 legacy), exit0; API nonincremental typecheck command above passed, exit0. No failing run/fix or RED cycle. Expected injected legacy gallery/detail diagnostics are not live failures. Timeout case completed in about268ms including loopback overhead; late rejection observed and fast timer cleanup tested. Auth client usage on public path is trapped by the mock.

TEL-01 size: 329 authored added/deleted lines (318 new module/test lines, 11 tracked mount/limiter lines). Limiter adds optional message/cap injection; default WhatsApp message/quotas unchanged. Capacity test lowers injected cap because default2,000 is unreachable before global600/minute; this tests the same fail-closed branch without inflating production limits.

Preparation performed mapping/config/runner checks and a small Zod runtime probe only; no inherited suite pass claim. Initial/current pre-implementation Git status contains only this tracker. Schema handoff is user evidence, not deployed proof. No backfill or frontend/QR/directions/detail instrumentation is included.

`skill_resolution: paths-injected`; both exact requested work-unit-commits and cognitive-doc-design skill paths were read before preparation and again before implementation. Engram rejected the runtime session ID as unregistered earlier; writes omit session_id without inventing/registering one.
