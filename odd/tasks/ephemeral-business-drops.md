# Ephemeral business drops

Status: DROP-01, DROP-02, and DROP-03 complete. Parent review remains outside this subagent's scope.

Local locator: `odd/tasks/ephemeral-business-drops.md`.
Full memory mirror: project `plataforma-emprendimientos`, topic `odd/ephemeral-business-drops/tasks`.

## Objective and scope

Provide temporary business announcements, owner-only writes, approved public discovery, and list/profile enrichment. Application edits are restricted to `apps/api`; this tracker is the authorized exception. No frontend, shared-source, database, remote, credentials, services, installs, commits, or SDD changes. The parent handles native review; this subagent does not invoke review. There is no permanent no-review constraint.

The user confirms the deployed table contract (`id`, `business_id`, `title`, `description`, `expires_at`, `created_at`); live schema verification is not authorized. Use a narrow API-local typed Supabase extension, not global `any` or invented RPCs.

TDD: no explicitly enabled configuration found in preparation; ordinary functional checks, no claimed RED-first cycle. The 400-line guideline is advisory: retain readable, substantial tests.

## DROP-01 — Endpoints, ownership, validation

Status: complete.

- [x] Public `GET /api/v1/drops`: strict `expires_at > now`, inner approved-business join, basic business/category projection, newest first.
- [x] Authenticated owner-only POST and DELETE; no administrator bypass.
- [x] UUID validation after authentication; trimmed title 4–90, optional nullable trimmed description up to 240, literal 24/48 duration defaulting to 24.
- [x] Expire previous active rows before insert; stop on expiration failure, propagate insertion failure, return 201.
- [x] Scope deletion to both business and drop identifiers.
- [x] Functional tests cover projection, approved filtering, strict expiration boundary, defaults/validation, auth/UUID order, owner/admin rejection and success, write order, failures, and cross-business isolation.

Evidence: `pnpm.cmd --filter @plataforma/shared build` exited 0; `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.drops.test.ts` passed 11/11, failed 0. Runtime harness: loopback HTTP with mocked database/auth boundaries; no live database access.

Rollback: remove `business.drops.ts`, its focused tests, drops registrations in `business.routes.ts` and `index.ts` as one behavior unit.

## DROP-02 — Batch enrichment and spatial regression

Status: complete; depends on DROP-01.

- [x] List/profile return `active_drop: { id, title, description, expires_at } | null` and `has_active_drop`.
- [x] Batch list query, no N+1; same active rule for profile.
- [x] Preserve approved filters and authenticated profile behavior.
- [x] Test empty/expired/populated/multiple rows, deterministic latest selection, query count, and database errors.
- [x] Regression-test map/nearby passthrough for `has_active_drop`, `active_drop_title`, and `active_drop_expires_at`; no spatial SQL or enrichment changes.

Evidence: focused drops suite passed 18/18; nearby/moderation/engagement/spatial suites passed 63/63, failed 0. Initial runs exposed missing fluent methods in test doubles (17/18 and 56/63); updated mocks to represent the new drops query, then reran successfully. Latest selection orders by created_at DESC, id DESC. Runtime harness: mocked HTTP list/profile/spatial scenarios.
Rollback: remove enrichment helper/call sites and associated assertions only; retain DROP-01.

## DROP-03 — Verification and delivery

Status: complete; depends on DROP-01 and DROP-02.

- [x] Normalize source and run all required commands, recording exact outcomes.
- [x] Run affected existing API tests; never run live-mutating `src/scripts/test-endpoints.ts`.
- [x] Confirm only API files and this tracker changed.
- [x] Confirm visibility, owner-only writes, scoped deletion, batch enrichment, and spatial passthrough coverage.
- [x] Report concurrency/failure limitation.
- [x] Refresh full mirror and read back tracker/mirror.

Required commands:

```powershell
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.drops.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.nearby.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.spatial.test.ts
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
git diff --check
```

Final evidence (foreground, after confirming all changed sources use LF):

- Shared build: exit 0.
- Focused drops command: 18 passed, 0 failed, exit 0.
- Four-suite regression command: 63 passed, 0 failed, exit 0.
- Additional `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/search/search.test.ts`: 12 passed, 0 failed, exit 0.
- API TypeScript command: exit 0, no diagnostics.
- `git diff --check`: exit 0; only Git LF-to-CRLF advisory warnings, no whitespace errors.
- `git status --short`: only seven modified API files, two new API files, and this tracker. No authored shared build output.
- Mirror: observation #197, full tracker content refreshed after each work unit and read back.

Runtime harness: all 93 tests use local mocked boundaries; no live service or deployed schema was exercised. Rollback: verification metadata only; tests stay with behavior. Full authored change exceeds the advisory 400-line guideline because readable behavior tests are retained; no commits were requested or created.

## Limitations and handoff

Creation uses two separate writes, not a transaction. Concurrent creates may leave multiple active drops; insertion failure after expiration may leave none. No race-free uniqueness is promised. Deterministic read selection does not make writes atomic. Live deployed-table behavior remains unverified.

Parent read the original tracker and full observation #197 before delegation. This subagent read the tracker before edits. CodeGraph was used first; parent-session deduplication omitted source here, so specific omitted files were read locally.

Skill resolution: `work-unit-commits` read from the exact requested absolute path before work; `cognitive-doc-design` loaded for tracker maintenance. No commits or review invoked.
