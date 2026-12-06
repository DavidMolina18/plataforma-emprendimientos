# Favorites API and coordinate contract

Status: FAV-01 and FAV-02 locally verified. Awaiting parent-owned native review; no deployment or review certification.
Local locator: `odd/tasks/favorites-api.md`.
Full mirror: project `plataforma-emprendimientos`, topic `odd/favorites-api/tasks`.

## Objective, problem, and why

Expose authenticated favorites listing and toggling in `apps/api`, and protect coordinates in the main business list. Clients need a user-scoped favorites contract without losing location information or changing existing spatial transports.

## Authorization and boundaries

The parent read and reconciled this tracker with full Engram observation #206, then explicitly authorized sequential FAV-01 and FAV-02 implementation without an intermediate pause. One writer owns the source changes. Parent owns native review; no review commands, freeze, or consent actions are authorized here.

The future implementation scope is API favorites routes, controllers, UUID validation, router export/mount wiring, matching offline tests, and coordinate-contract regression tests. Change business listing production code only if evidence shows a contract gap. Favorites are already typed in shared; no shared edits are needed.

Do not add business status, owner, publication, visibility, or other eligibility restrictions to favorites beyond the existing table contract. Preserve existing business-list visibility behavior. Never accept a caller-supplied user ID as the authenticated identity.

No frontend, shared, SQL/migration, configuration, dependency, lockfile, environment, credential, remote, service, install, commit, SDD, or review work is authorized. An isolated Express loopback listener is allowed solely within the offline test harness; no application server or real Supabase client may run.

About 400 authored additions plus deletions is an advisory review budget, not a hard limit. Keep tests with their behavior. Never omit tests, compress code, or remove documentation to fit; report an honest overage or a cohesive split.

## Exact acceptance criteria

### Authenticated favorites

- GET `/api/v1/favorites` requires existing authentication and uses `req.user.id`.
- Read only that user's favorites, ordered by `created_at` descending.
- Return exactly the success contract `{ success: true, data: { ids: string[], count: number } }`, with business IDs in query order and count matching the returned IDs. An empty result returns `ids: []` and `count: 0`.
- POST `/api/v1/favorites/:businessId/toggle` requires authentication and validates `businessId` as a UUID with the existing Zod validation conventions before favorites database work.
- Check the existing `(user_id, business_id)` pair. If present, delete only that pair; if absent, insert only that pair with the authenticated user ID.
- Return `{ success: true, data: { business_id: businessId, is_favorite: boolean } }`, false after deletion and true after insertion. Do not substitute camelCase keys or add a different response shape.
- Explicitly scope every favorites read/delete to the authenticated user; pair checks/deletes also filter the target business. Insert the authenticated user ID explicitly. The service-role database client cannot substitute for these filters.
- Use existing asynchronous/error middleware conventions. Test returned database errors and thrown failures without reporting success or continuing into a mutation after a failed pair check.
- Do not add a business visibility preflight or change the table contract. Do not claim concurrency guarantees beyond the requested check/delete-or-insert flow.

### Coordinates and compatibility

- The main GET `/api/v1/businesses` result retains `latitude`, `longitude`, and `address`, including zero coordinates and null values as returned by the database.
- Preserve the current category join, filtering, ordering, response envelope, and active-drop enrichment.
- Preserve `/api/v1/businesses/map` and `/api/v1/businesses/nearby` route precedence, validation, RPC arguments, raw result ordering, and existing `lat`/`lng` transport fields. Do not rename them to `latitude`/`longitude`.
- No opportunistic spatial, business eligibility, or shared-type changes.

## Evidence, TDD mode, and skills

- Initial `git status --short` was empty. The repository has its own `.codegraph/`; CodeGraph was consulted before structural exploration.
- `apps/api/src/index.ts` mounts module routers before the error middleware and starts the application listener; offline tests must not import it in a way that starts that listener.
- CodeGraph confirmed `requireAuth` verifies the token, loads a profile, and sets `req.user`; `getSupabaseDbAdmin()` is the separate service-role database client.
- CodeGraph confirmed the current main list handler is named `getAllApproved` and uses `select('*, category:categories(*)')`. Coordinates are already selected; FAV-02 should normally require regression tests, not a rewritten projection.
- API/root package manifests and `odd/tasks/nearby-businesses-endpoint.md` were read. They provide no explicit TDD enablement; the existing tracker records ordinary functional work with TDD off.
- TDD mode: **off**. Tests remain required in the same work unit; do not claim a mandatory RED-first cycle or fabricate RED/GREEN receipts.
- Runner: `pnpm --filter @plataforma/api exec tsx --test`, using existing `node:test` tests and the supplied `require.cache` Supabase-mocking pattern. On Windows, `pnpm.cmd` is the equivalent executable.
- `skill_resolution: paths-injected`. Read the exact requested `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` before work; also loaded `cognitive-doc-design` for this review-facing document. No agent/model override or registry update was performed.
- No tests, typechecks, or application harnesses have run during preparation. Source contracts above combine inspected code with the parent's explicit implementation requirements; deployed behavior is not certified.

## FAV-01 — Authenticated favorites routes, controllers, and tests

State: locally verified.

- [x] Add favorites router/controller/validation under `apps/api/src/modules/favorites/`; export through `apps/api/src/modules/index.ts` and mount `/api/v1/favorites` in `apps/api/src/index.ts`.
- [x] Implement both exact contracts, using existing auth/error conventions and explicit authenticated-user/pair filters without extra business restrictions.
- [x] Add `apps/api/src/modules/favorites/favorites.test.ts` covering unauthenticated requests, malformed UUID rejection before favorites I/O, empty and ordered lists, correct count, insert/delete branches, exact envelopes, user isolation, and all database failure boundaries.
- [x] Use fake auth/database exports installed before router import. Assert query filters and inserted values, not only response JSON. Include another user's pair to catch an unscoped lookup/delete.
- [x] Exercise production router requests through the isolated loopback harness and close listeners reliably. Record exact focused command, exit code, test counts, and any failure/fix/rerun evidence.
- [x] Run API typecheck and inspect wiring/scope without starting the application entrypoint. Record exact results and changed paths.

Focused verification after authorization:
`pnpm --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts`.

Runtime boundary: the same offline production-router harness, with mocked auth/database and no live backend. Authentication rejection and validation must prevent favorites database access.

Rollback boundary: remove only the newly authored favorites module/tests, its export from `apps/api/src/modules/index.ts`, and its import/mount in `apps/api/src/index.ts`. Preserve all existing routers, authentication implementation, business behavior, and unrelated work. Record the actual file set after implementation; no commit is required.

## FAV-02 — Coordinate contract and spatial regression

State: locally verified; FAV-01 document and full mirror were read back before starting.

- [x] Extend `apps/api/src/modules/business/business.spatial.test.ts` with main-list assertions for `latitude`, `longitude`, and `address`, including zero and null fixtures. Use existing harness patterns.
- [x] Verify category projection and enrichment retain those fields. Keep production code unchanged if the existing wildcard selection and response already satisfy the requirement.
- [x] Retain/regress `/map` and `/nearby` transport, RPC arguments, response ordering, and route precedence; do not broaden source changes to those endpoints.
- [x] Run the focused favorites and spatial/nearby tests, then all existing API test files listed below, and API typecheck. Record exact results, not planned pass claims.
- [x] Inspect final diff, status, whitespace, authored size, rollback paths, and scope. Update this full document and its full mirror with actual receipts and read both back before handoff.

Focused verification after authorization:
`pnpm --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.nearby.test.ts`.

Regression verification after authorization:
`pnpm --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.nearby.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.drops.test.ts src/modules/search/search.test.ts`.

Additional checks after authorization:
`pnpm --filter @plataforma/api typecheck`; `git diff --check`; `git diff --stat`; `git status --short`. Account separately for untracked authored tests/documents when measuring size and checking whitespace. Do not build or install prerequisites silently; report any missing local prerequisite.

Runtime boundary: mocked main-list, map, nearby, and favorites requests within the isolated test harness. Live database ordering, table constraints, RLS, and deployed RPC behavior remain outside offline verification.

Rollback boundary: remove only newly added coordinate/regression assertions in `apps/api/src/modules/business/business.spatial.test.ts` and any strictly necessary authored list-contract fix in `apps/api/src/modules/business/business.controller.ts`. If another existing test file must change, name that exact delta in the implementation receipt. FAV-01 remains independently reversible.

## Progress, handoff, and next step

Task count: **2** stable tasks: **FAV-01** and **FAV-02** locally verified.

Preparation checkpoint: exact work-unit skill read; clean baseline observed; relevant source/manifests/tracker inspected; this task document prepared. Full Engram mirror save/readback and local document readback are required for the handoff receipt. If memory is unavailable, mark mirror/readback pending and report it; do not substitute a summary.

FAV-01 receipt: `pnpm --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts` and `pnpm --filter @plataforma/api typecheck` were blocked before execution by PowerShell's pnpm.ps1 execution policy (no process exit code). Retried the existing Windows executable without changing policy: `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts` exited 0, 14 passed, 0 failed/cancelled/skipped/todo; `pnpm.cmd --filter @plataforma/api typecheck` exited 0 without diagnostics. Expected error logs came from negative fixtures. No test failure, RED claim, dependency/build step, live client, or application listener occurred.

FAV-01 authored paths: `apps/api/src/modules/favorites/favorites.controller.ts`, `favorites.routes.ts`, `favorites.validation.ts`, `favorites.test.ts`, plus the router export/mount in `apps/api/src/modules/index.ts` and `apps/api/src/index.ts`. Existing validation/query/mock patterns were reused; no new library API required Context7. CodeGraph returned selected source; directed filesystem reads filled omitted modules-index, spatial-test, routes, validation, and error-middleware details. No formatter configuration was introduced or normalizer run.

FAV-02 receipts (all foreground, no source edits after these runs):

- `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.nearby.test.ts` exited 0: 45 passed, 0 failed/cancelled/skipped/todo.
- `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/favorites/favorites.test.ts src/modules/business/business.spatial.test.ts src/modules/business/business.nearby.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.drops.test.ts src/modules/search/search.test.ts` exited 0: 109 passed, 0 failed/cancelled/skipped/todo.
- `pnpm.cmd --filter @plataforma/api typecheck` exited 0 without diagnostics. Expected negative-fixture database/transport/gallery logs were not test failures.
- `git diff --check` exited 0. `git diff --stat`, `git diff --numstat`, `git status --short`, and the full tracked diff were inspected. For each new favorites file and this tracker, `git diff --no-index --check -- NUL <path>` exited 1 for new-file differences with no whitespace diagnostics, only LF/CRLF notices.
- No formatter configuration was found in the targeted configuration search or a formatter script in the inspected manifests; no source-mutating normalizer was required or invented.

FAV-02 changed only `apps/api/src/modules/business/business.spatial.test.ts`: two coordinate/category/enrichment regressions and mock recording/active-drop fixtures. Existing list, map, and nearby production code needed no change. Main-list zero/null coordinates, address, category join/filter, descending-order request, and active/inactive drop enrichment were verified; existing spatial/nearby tests passed unchanged. Roll back this task by removing only those spatial-test deltas.

Final authored source/test size: tracked 59 additions/4 deletions plus 267 new favorites lines = 330 changed lines (44 controller, 14 routes, 5 validation, 204 tests). The preparation/receipt tracker is additional documentation, so the aggregate including it exceeds the advisory 400-line budget. Behavior/tests were not compressed or omitted; preparation documentation and the two existing work units provide the honest review boundaries. Final scope is the four new favorites files, API entrypoint mount, module export, spatial tests, and this tracker only. No shared, business production, frontend, SQL, dependency, lockfile, configuration, environment, service, remote, commit, SDD, or review changes occurred.

Next step: parent reads this final tracker and full mirror #206, then handles native review. Both tasks have offline verification only; deployed database constraints and concurrent toggle outcomes remain uncertified. After final reporting, make no further writes unless requested by the parent.
