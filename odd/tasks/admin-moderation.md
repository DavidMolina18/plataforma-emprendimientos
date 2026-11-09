# Admin moderation

Status: frontend completion implemented; T6 required checks pass; browser/live-service verification remains open. Previous T1–T3 evidence retained as historical context. Stable tasks: T1–T6. Mirror: project `plataforma-emprendimientos`, topic `odd/admin-moderation/tasks`, observation #27.

## Objective and corrected contract

Provide a functioning Spanish admin review panel without weakening public privacy. The existing public approved-only list cannot supply pending or rejected records or private owner details. The user authorized the necessary API extension and frontend implementation.

- Use `GET /api/v1/businesses?status=PENDING|APPROVED|REJECTED`. Any explicit status, including APPROVED or invalid/empty input, selects an authenticated ADMIN-only branch before validation. Never add `/businesses/admin`.
- Without status, preserve public approved-only listing and category behavior; never project owner profiles publicly.
- Three status tabs only, default PENDING. No all/category/modality filters. Modality is display-only, derived from address; null/blank remains unknown.
- Reuse protected ADMIN PATCH with APPROVED/REJECTED only. No rejection reasons, schema changes, dependencies, or extra features.

## Scope, baseline, and constraints

Authorized implementation: business controller/routes/validation and adjacent local tests under `apps/api/src/modules/business/`; `apps/web/src/lib/api.ts`, `types/business.ts`, new `app/admin/page.tsx`, focused modules/tests under `components/admin/`; this document and full mirror. Read auth/shared configuration without rewriting it. Additional paths/tooling/configuration require scope confirmation.

Preserve pre-existing dirty controller/routes, web API helpers, `app/dashboard/page.tsx`, untracked `components/EditBusinessModal.tsx`, and `.atl/`. Initial relevant diffs were captured before implementation: controller owner GET/PATCH, routes `/me`, and web owner fetch/update helpers are baseline, not moderation changes. No resets, unrelated edits, commits, pushes, remote calls, service-role harness, or SDD initialization. Parent handles candidate-bound native review after final bytes.

Private reads use category plus `owner:profiles!businesses_owner_id_fkey(name,email)` only, nullable owner, private/no-store responses. UI uses canvas/carbon/slateVeil/electricCyan and red/amber rejection. Neutral Spanish UI; English technical artifacts. Support reduced motion, keyboard dialogs, loading/error/empty states, per-ID mutation locks, stale-request/auth/tab protection, and accessible notifications. The newer requirement supersedes removal only after success: remove optimistically BEFORE PATCH settles; on failure restore original ordering in the correct session/status without undoing concurrent successes.

Current completion scope: frontend admin page/components and focused adjacent tests only, plus this task document and full mirror. Existing API is sufficient and read-only for this completion. No auth/dashboard/schema/configuration/dependency/backend edits, installs, services, live-service harness, credentials, commits, remotes, delegation, SDD, or native review actions.

## Testing resolution

TDD unspecified / not explicitly enabled; ordinary checks and useful isolated functional tests, not mandatory RED. Inspected root/API/web/shared package scripts and TypeScript configurations: no test scripts, dedicated test-runner dependencies/configuration, or explicit TDD setting found. Existing tsx and Node tooling may execute isolated tests without dependencies/configuration changes. Framework presence does not enable TDD. Existing `apps/api/src/scripts/test-endpoints.ts` mutates Supabase fixtures and must not run. No lint claim: no lint scripts in packages.

## T1 — Protected status listing

- [x] Branch on explicit status presence on existing GET before public validation; require auth and ADMIN even for APPROVED/invalid status.
- [x] Validate three statuses, project private owner name/email through confirmed FK, return newest-first category/owner rows with private/no-store headers.
- [x] Preserve public no-status behavior and protected PATCH; cover authorization/validation/privacy with isolated local evidence alongside behavior.

Acceptance: missing/invalid credentials rejected; non-admin forbidden; each valid status returns only matching rows; invalid/empty/repeated status rejected after guard; no-status public list unchanged; errors not disguised as empty success.

Rollback: remove only authored explicit-status routing/controller/validation and associated tests; preserve baseline owner routes and existing PATCH.

## T2 — Typed modular admin UI

- [x] Strict admin types and token/no-store/AbortSignal helpers parsing success:false/error envelopes.
- [x] Guard after auth initialization; anonymous login link and non-admin restricted state; no protected fetch before ADMIN resolution.
- [x] Animated three-status tabs default PENDING; cards with images, name/tagline/category, owner name/email with ID fallback, date, and honest address-derived modality.
- [x] Full details/story/contact and accessible native details/rejection dialogs, focus management, reduced motion, safe links, missing/broken-data states.
- [x] PATCH approve/reject with per-ID ref locks, retry/error/success announcements, joined-data preservation, immediate removal from old tab, and stale list/auth/tab/mutation protection.
- [x] Add feasible isolated helper/state tests with behavior; do not invent browser execution evidence.

Acceptance: no unauthorized data flash/fetch; no extra filters; null modality unknown; keyboard dialogs/cancel/focus restoration supported; failure retains item; repeated actions locked; stale reads cannot undo successful updates. Existing backend remains last-write-wins across multiple admins, not optimistic concurrency control.

Rollback: remove authored admin page/modules/types/helpers/tests only; preserve every baseline API helper and dashboard/modal file. T1 can remain independently safe.

## T3 — Checks and evidence

- [x] Run required checks in order after normalization, recording command/output/exit code; fix introduced failures only.
- [x] Run added isolated tests; distinguish automated coverage from unexecuted browser/live-runtime scenarios.
- [x] Audit diff/baseline/privacy and update this full mirror after each task. No native review or commits.

Required commands:

```text
pnpm --filter @plataforma/shared build
pnpm --filter @plataforma/api typecheck
pnpm --filter @plataforma/web exec tsc --noEmit --incremental false
pnpm --filter @plataforma/web build
```

Acceptance: every result passed/failed/blocked with evidence; required failure means partial status. Normal build public font fetch allowed, no remote probing. Supabase endpoint harness blocked by authorization, not N/A (runtime boundaries exist). Browser/accessibility execution remains a gap unless actually run.

Rollback: remove only authored verification additions; use T1/T2 narrow rollback for behavior, never blanket checkout/reset.

## Progress and next step

### T4 — Optimistic lifecycle, rollback, and functional tests

- [x] Remove immediately before awaiting PATCH; retain ordered source rows for failure rollback.
- [x] Protect duplicate IDs, concurrent decisions, stale reads, tab changes, and session disposal using the behavior seam actually used by the workspace.
- [x] Test unresolved mutation, success, failure ordering, concurrent/duplicate decisions, stale reads/tabs, and disposal without browser tooling.

T4 evidence: `pnpm.cmd --filter @plataforma/api exec tsx --test ../web/src/components/admin/moderation.test.ts`: 12/12 passed, exit 0. `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false`: exit 0 after adding an explicit test variable type (initial focused check exposed TS7022/TS7023 in a self-referencing initializer). The actual workspace uses tested ModerationSession through useSyncExternalStore. Original source ordering plus hidden locked IDs provides rollback without snapshot replacement; destination reads wait for all locks. Runtime harness: N/A for the isolated lifecycle; mounted/browser and live API boundaries remain unexecuted, not passed.

Rollback: revert only the completion's workspace lifecycle/helper/test changes; keep T1 and previous valid frontend behavior.

### T5 — Presentation, access guard, and focused tests

- [x] Denied state plus home link for every resolved unauthenticated/non-admin session; preserve loading guard and identity-keyed workspace.
- [x] Sliding `motion.div` with `layoutId="activeAdminTab"`; aspect-video cards, teal category, requested action colors and borders, honest metadata.
- [x] Native cinematic dialog, keyed AnimatePresence exits, reduced-motion-safe tab empty states; exact pending empty copy, no loading/error false empty.
- [x] Temporary accessible success toast with timer cleanup; persistent clear errors; retain confirmation, keyboard controls, retry, story/contact, and focus behavior.
- [x] Add focused feasible tests; explicitly distinguish static/server rendering evidence from mounted browser proof.

T5 evidence: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/admin/moderation.test.ts ../web/src/components/admin/presentation.test.tsx`: 19/19 passed, exit 0; `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false`: exit 0. Initial JSX test execution required explicit React imports under tsx's classic JSX transform; no config/dependency changes. Context7 verified Motion presence/layout/reduced-motion/completion APIs and React immutable external-store snapshots/cleanup before edits. Render tests cover actual card/tab/dialog/loading markup, not mounted interactions. Guard combinations and five-second timer/cancellation are functional tests. Exiting rows are inert and hidden from accessibility; native dialog stays modal during its close animation. Runtime/browser harness not run; keyboard/focus, actual animations, mounted auth transitions, and visual quality remain unverified.

Rollback: revert only completion presentation/guard/tests, independently of T4 and T1.

### T6 — Final verification

- [x] Run shared build, combined moderation tests, API typecheck, web nonincremental typecheck, web build, and diff check in that order, foreground from root using `pnpm.cmd`.
- [x] Record full commands/results, task outcomes, full mirror readback, review-size advisory, and remaining browser/live-service gaps. Any required failure means partial.

T6 receipt: foreground commands from repository root after final source normalization, in this exact order; all exit 0:

| Command actually executed | Observed result |
| --- | --- |
| `pnpm.cmd --filter @plataforma/shared build` | `tsc -p tsconfig.json`, no diagnostics |
| `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test src/modules/business/business.moderation.test.ts ../web/src/components/admin/moderation.test.ts ../web/src/components/admin/presentation.test.tsx` | 23 tests passed, 0 failed; local mocks/server rendering only |
| `pnpm.cmd --filter @plataforma/api typecheck` | `tsc --noEmit`, no diagnostics |
| `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | No diagnostics |
| `pnpm.cmd --filter @plataforma/web build` | Next.js 15.5.29 compiled in 9.9s; generated 10/10 pages; `/admin` 5.62 kB, first load 187 kB |
| `git diff --check` | No whitespace errors; Windows LF/CRLF advisory warnings only |

T4/T5/T6 complete for authorized local scope; no outstanding required check failures. Preliminary focused test/type errors and their fixes are disclosed in T4/T5 above. Full document mirror updated after each task; initial and final file/memory readbacks required. Only admin frontend modules/page, adjacent tests, and this document changed; backend/API helpers/auth/dashboard/schema/config/dependencies remain unchanged. New presentation.test.tsx is intentional. The completion exceeds the advisory 400-line budget including tests; cohesive rollback boundaries are T4 lifecycle and T5 presentation/guard. No test deletion, code-golf, commits, slicing, or native review actions.

Remaining gaps: no browser/mounted UI harness, real auth/database, or live service execution. Native focus trap/restoration, keyboard tab navigation, reduced-motion rendering, animated exit inertness, and visual quality need browser verification. Tests execute the actual workspace lifecycle and rendered components, not mounted hooks. Supabase harness remains unauthorized and was not run. Parent owns candidate lifecycle after final bytes.

Rollback: remove only completion verification records; never reset unrelated source.

| Task | State | Evidence |
| --- | --- | --- |
| T1 | Implemented | `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.moderation.test.ts`: 4 passed, 0 failed, exit 0 |
| T2 | Implemented; browser verification pending | `pnpm.cmd --filter @plataforma/api exec tsx --test ../web/src/components/admin/moderation.test.ts`: 6 passed, 0 failed, exit 0 |
| T3 | Checks complete; runtime gaps disclosed | Four required commands exit 0; final combined tests 10/10; no live/browser pass claimed |

T1 evidence: loopback Express server with replaced Supabase boundary (no env/secrets/remote access) verified auth, non-admin, all statuses, malformed/repeated input, owner projection, public category behavior, and database failure. Initial test run exposed an incomplete query stub (order must remain chainable), corrected in the test only. Bare `pnpm` was blocked by PowerShell execution policy; use the standard `pnpm.cmd` executable without changing policy.

T2 evidence: local mocked-fetch tests verified status URL/token/no-store/signal, PATCH body, preserved joins, error envelopes, malformed payload rejection, missing-token short circuit, abort propagation, unknown modality/date/safe-link fallback, and request revision invalidation. Native dialog interaction, per-ID locks in a mounted UI, and actual browser/auth transitions have not been executed; implementation presence is not a runtime pass.

### Previous T3 check receipt (historical)

Commands ran in the repository root, foreground, in required order after the final source normalization. `pnpm.cmd` is the Windows executable equivalent used because `pnpm.ps1` is policy-blocked; policy was not modified.

| Command actually executed | Observed result | Exit |
| --- | --- | --- |
| `pnpm.cmd --filter @plataforma/shared build` | `tsc -p tsconfig.json`, no diagnostics | 0 |
| `pnpm.cmd --filter @plataforma/api typecheck` | `tsc --noEmit`, no diagnostics | 0 |
| `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | No output/diagnostics | 0 |
| `pnpm.cmd --filter @plataforma/web build` | Next.js 15.5.29 compiled successfully (8.4s); generated 10/10 pages; `/admin` 6.69 kB, first load 182 kB | 0 |
| `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.moderation.test.ts ../web/src/components/admin/moderation.test.ts` | 10 tests, 10 passed, 0 failed | 0 |
| `git diff --check` | No whitespace errors; existing Windows LF/CRLF advisory warnings | 0 |

No required command is still failing. The preliminary isolated run's query-stub failure was corrected; no baseline build failure was observed. No standalone lint command was run or claimed. No dependencies/configuration/schema changed, no Supabase harness or credentials used, no native review or commit launched. The source diff retains baseline owner GET/PATCH and web owner helpers; dashboard, edit modal, and `.atl/` were not edited.

Runtime gaps: no browser engine or mounted UI harness was run. Native focus trap/restoration, keyboard/reduced-motion rendering, auth transitions, duplicate-click locks, and full hook-level concurrency still require browser verification. The isolated tests cover actual Express middleware with a replaced Supabase boundary and actual helpers/revision primitive, not remote auth/database correctness. Existing server PATCH is last-write-wins for multiple admins.

Next: parent performs candidate-bound native review on these final bytes and schedules authorized browser/live-service verification as needed. The authored change exceeds the advisory 400-line review budget; T1 API plus tests and T2 UI plus tests are cohesive review boundaries, not permission to create PRs/commits. Tests were retained. No autonomous slicing or commits.
