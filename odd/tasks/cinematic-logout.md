# Cinematic logout with safe delayed session clearing

Status: **T1–T3 implemented; all required implementation checks passed with the Windows launcher substitution below; browser proof remains unavailable**. Exactly three tasks, in order **T1 → T2 → T3**. Canonical file: `odd/tasks/cinematic-logout.md`. Full Engram mirror: project `plataforma-emprendimientos`, topic `odd/cinematic-logout/tasks`, observation **#40**.

## Objective, problem, and why

Provide visible 600 ms desktop/mobile logout feedback while cancelling authentication immediately. Retain the user/token until owned completion, then clear the session safely and navigate protected locations to `/`. Transition to public buttons without losing the existing skeleton or reserved layout.

Before implementation, the helper cancelled and immediately cleared, `AuthContextType.logout` returned void, context delegated directly, and desktop closed its dropdown before logout. The dashboard effect pushed `/login?redirectTo=/dashboard` on auth clearing, creating a competing redirect. The existing `electricCyan` token is already `#33ddff`.

## Scope, constraints, and authorized roots

- Initial tracking-only preparation is complete; parent subsequently authorized local implementation and checks. Authorized roots: `apps/web/src/context/`, `apps/web/src/types/auth.ts`, `apps/web/src/components/Navbar.tsx`, minimal adjacent auth/UI helpers/tests, and `apps/web/src/app/dashboard/page.tsx` only for minimal guard coordination.
- Preserve prior dirty work: modified `Navbar.tsx`, `AuthContext.tsx`, `NewBusinessForm.tsx`, shared `business.schema.ts`; untracked `AuthLoading.tsx`, `AuthLoading.test.ts`, `NewBusinessForm.category.test.ts`, `auth-operations.ts`, `auth-operations.test.ts`, and `odd/tasks/auth-navbar-loading.md`. Preserve their prior behavior/hunks; unrelated files remain byte-for-byte unchanged.
- No installs, services, backend changes, credentials, remote operations, commits, SDD, or review actions. RDD on/global is parent-reported; parent owns final native review, not this agent.
- CodeGraph already attempted and absent: targeted filesystem fallback authorized, no indexing. English artifacts and neutral requested Spanish UI. Keep server layout, auth skeleton, request deadlines, registration auto-login, and unrelated navigation; no speculative chunk/cache changes.
- Behavior, tests, evidence, and rollback stay in each work unit. About 400 lines/task is advisory: report honest overages, never omit tests or cosmetically shrink code. No commits implied.

## T1 — Async 600 ms logout lifecycle, type, and tests

Status: **implemented; focused checks passed**. Dependency: none.

- [x] Public `logout: () => Promise<void>` retains provider/helper delegation. Logout pending does not reuse restoration `isLoading` or show the skeleton.
- [x] Cancel restore/login/register immediately, before awaiting; retain memory/persistence through 599 ms and clear only the owned session after 600 ms (scheduler may run later, never earlier).
- [x] Duplicate activation shares the pending promise without restarting its timer or repeating clearing. Superseding auth/disposal rejects cancelled logout and clears its timer; callers settle without stale writes/finalizers. New owner/re-setup cannot be cleared by the old timer.
- [x] Keep storage failures contained: memory clears even when removal is blocked; do not claim blocked persistence was removed. Preserve existing validation, deadlines and auth cancellation behavior.
- [x] Actual-helper tests cover controlled 599/600 ms retention, completion, duplicates, immediate request abort, logout versus new login/restore/register, disposal/re-setup, cleanup, and throwing storage. Prior synchronous logout expectations now await completion without weakening cancellation assertions.

Acceptance: owned clear once after 600 ms, immediate cancellation, no stale mutation of newer/disposed auth. Synchronous `getLogoutPhase()`/`acknowledgeLogout()` provides explicit navigation handoff without React effect-order dependence.

Receipt: T1's focused command contained only `auth-operations.test.ts` and `AuthLoading.test.ts` with the same runner/tsconfig arguments below; passed **22/22, exit 0**, twice including the explicit timer-owner check. No browser proof.

Rollback: revert only cinematic-logout hunks in `context/auth-operations.ts`, `context/AuthContext.tsx`, `types/auth.ts`, and their tests. Restore callers consistently if reverting the promise contract. Keep every prior auth-loading/helper/test change; no blanket reset or deletion of pre-existing untracked files.

## T2 — Shared desktop/mobile pending Spanish UX and protected-only navigation

Status: **implemented; focused checks passed**. Dependency: T1.

- [x] One action and local `isLoggingOut` drive both surfaces; a shared synchronous ref lock prevents re-entry before React renders. Both buttons disable; pending feedback remains visible through outside-click, Escape, route changes, and responsive surface changes.
- [x] Shared `LogoutButton` shows exactly `Cerrando sesión...`, cyan status/spinner, reduced opacity and `motion-safe:animate-spin`, with disabled/busy/status semantics. Do not close desktop dropdown immediately. Reset pending on cancellation; avoid local updates/navigation after unmount.
- [x] Await owned completion; reject/ignore cancelled or superseded completion, including supersession between promise resolution and UI continuation. Read current `window.location.pathname`, not an activation-time closure.
- [x] Replace with `/` only for exact `/dashboard`, `/admin`, `/emprendimientos/nuevo` or `root + '/'` descendants. Public paths and prefix lookalikes stay put. Never perform navigation before completion.
- [x] Dashboard guard explicitly consults the synchronous phase: completion remains held through route commit, then Navbar acknowledges it. New auth resets handoff immediately. Ordinary unauthenticated guarding retains `/login?redirectTo=/dashboard`; no arbitrary sleeps/global bypass.
- [x] Actual-helper action tests cover repeated activation, timing, current-route changes, segment boundaries, cancellation/disposal/unmount/post-resolution supersession and guard handoff. Static button rendering verifies both variants; source assertions verify wiring/dismissal and unchanged login target. These are not mounted React/browser tests.

Acceptance: shared visible pending UX; one protected redirect, no public/stale redirect, ordinary guard restored after acknowledgement.

Receipt: T2's focused command added `logout-navigation.test.ts` to T1's files with the same runner/tsconfig arguments below; passed **29/29, exit 0**; web `tsc --noEmit --incremental false` passed, exit 0. Initial run was **28/29** because JSX static rendering required an explicit React import under the existing tsx/Next preserve configuration; fixed in `LogoutButton.tsx`, then rerun passed. No browser proof.

Rollback: revert only T2 Navbar/guard hunks and remove new `LogoutButton.tsx`, `logout-navigation.ts`, `logout-navigation.test.ts`; revert the narrow existing skeleton-test adjustment consistently. Keep T1 and all prior skeleton/dropdown/navigation/form/schema work.

## T3 — Keyed wait transitions, stable layout, and regression verification

Status: **implemented; final checks passed**. Dependencies: T1 and T2.

- [x] Use `AnimatePresence mode="wait"` with one keyed child at a time; keys exactly `user-menu` and `public-buttons`. Normal motion exactly: `initial={{ opacity: 0, y: -6 }}`, `animate={{ opacity: 1, y: 0 }}`, `exit={{ opacity: 0, y: 6 }}`, `transition={{ duration: 0.25, ease: 'easeInOut' }}`. Applied consistently desktop/mobile; distinct `auth-loading` key preserves loading.
- [x] Reduced-motion preference removes travel and duration without changing the 600 ms lifecycle. `useIsPresent` makes exiting controls inert and aria-hidden. Existing dropdown/drawer movement also respects reduced motion. Actual browser focus behavior remains unverified.
- [x] Keep desktop `h-12 w-[19rem] lg:w-[21rem]` and mobile `min-h-[11rem]`, name truncation, branding/nav/hamburger and existing loading branches. A nested mobile minimum-height content slot also reserves space during exit-before-enter. Reset stale profile-open state on auth clearing, not at activation.
- [x] Tests cover exact keys/wait/motion, reduced motion, slots and skeleton invariants; static rendering covers present transition contents. Source assertions cover exiting inert wiring, not actual animation execution. No invariant was removed to pass.
- [x] Normalized source, then reran all required commands foreground from repo root. Final results below; no source changes after that sequence. An earlier successful build was repeated after final profile/hamburger normalization.
- [x] Recorded size/baseline evidence below. Browser timing, measured layout/CLS, focus, hydration and mounted guard navigation remain unverified without a real authorized harness; static checks/build are not visual proof. Runtime boundaries exist, so absent harness is a gap, not N/A.

Acceptance: all required implementation checks pass, else partial/blocked. Browser gaps stay explicit even if every check passes.

Final receipt (all foreground from repo root, after last source normalization):

| Exact observed command | Result / exit |
| --- | --- |
| `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/context/auth-operations.test.ts ../web/src/components/AuthLoading.test.ts ../web/src/components/logout-navigation.test.ts ../web/src/components/AuthControlsTransition.test.ts` | 33 passed, 0 failed, exit 0 |
| `pnpm.cmd --filter @plataforma/shared build` | `tsc -p tsconfig.json`, no diagnostics, exit 0 |
| `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | No diagnostics, exit 0 |
| `pnpm.cmd --filter @plataforma/web build` | Next.js 15.5.29 compiled in 6.8s; 10/10 pages, traces complete, exit 0 |
| `git diff --check` | Passed, exit 0; LF/CRLF advisory warnings only |

Size evidence: five newly authored files contain **297 lines** including tests: transition 31 + transition tests 52 + button 29 + navigation helper 41 + navigation tests 144. Scoped tracked diff against HEAD is dashboard 4/3, Navbar 76/53, AuthContext 26/149, types 3/2 additions/deletions. Together with current pre-existing untracked helper/test/skeleton files (196 + 330 + 12 + 40), the cumulative auth candidate is **1,191 changed lines** excluding tracking docs. This includes prior auth-loading work; it is not an exact cinematic-only or per-task authored count. Prior task receipt reported 684 lines, so cumulative snapshot growth is 507, not a claim of isolated diff size. Advisory overage is disclosed rather than shrinking/removing tests. Auxiliary `rg` count command was unavailable; source line counts were verified through Read instead. No required implementation check remains failing.

Protected baseline `git hash-object` values matched before/after: NewBusinessForm `0efa7ecfed7a02a308fecf9f4875c8564a14fa36`, shared schema `a22e6b90881ebba5c3f9a9f40daf146ea9f8feb4`, category test `bfec6bb06911dd8826e1e27bf8d61585cdd95d46`, prior task document `0a1eb43d9c724fc11e456193587225ed6658d32d`. Final status contains only baseline dirty paths plus the authorized cinematic source/test/type/guard paths and this document. Existing AuthLoading source is unchanged; its test retains invariants with only the pending-aware hamburger assertion adjusted.

Rollback: remove only T3 motion wrappers/helpers/tests and verification additions; retain T1/T2 and prior stable skeleton/slots. Never delete `.next`, reset the repo, or remove unrelated work.

## TDD, documentation evidence, and required checks

TDD off per supplied context; no configured mandate found in bounded root/web/API scripts and repository agent/config filename inspection. Tests use existing `node:test` via API `tsx`; no web test script or configured browser runner found in targeted search (not an exhaustive audit). Tests remain required; forced red-first is not required.

Context7 verified Motion wait-mode keyed-child sequencing, `useReducedMotion`, `useIsPresent`, and Next.js 15.5 App Router `replace`/pathname navigation before the corresponding library-specific implementation. No private code was sent.

Run foreground from `C:/Users/Usuario/Downloads/Desarrollo/plataforma-emprendimientos`:

```text
pnpm --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/context/auth-operations.test.ts ../web/src/components/AuthLoading.test.ts ../web/src/components/logout-navigation.test.ts ../web/src/components/AuthControlsTransition.test.ts
pnpm --filter @plataforma/shared build
pnpm --filter @plataforma/web exec tsc --noEmit --incremental false
pnpm --filter @plataforma/web build
git diff --check
```

New focused tests are appended to the first command. Exact `pnpm` was blocked by PowerShell `pnpm.ps1` execution policy before tests launched; observed equivalent commands use **`pnpm.cmd`** with identical arguments, without changing policy or dependencies. All final checks passed via that launcher. Forecast given before execution: production build about **30–90 seconds**, writes `.next`; shared build generates normal output. Both builds ran normally; no install or cache deletion.

Browser verification: **unavailable; no visual proof claimed**. If an authorized real harness becomes available, check desktop/mobile/long names, repeated and keyboard activation, current public/protected route transitions, reduced motion, 600 ms feedback, wait sequencing, reserved geometry and dashboard handoff. Do not start services/remote/credentialed flows without authorization.

## Progress, next step, and tracking rollback

| Task | State | Observed checks |
| --- | --- | --- |
| T1 | Implemented; checked | 22/22 focused tests, exit 0 |
| T2 | Implemented; checked | 29/29 focused tests and web tsc, exit 0 |
| T3 | Implemented; checked | 33/33 final tests; shared build, web tsc/build, diff check passed; browser unavailable |

Next: hand normalized candidate and receipts to parent for final native review. Full file/mirror are updated and read back at each checked task boundary. No review performed here. Browser/mounted behavior remains an explicit verification gap, not a completed task receipt. Tracking rollback removes only this new document and retires its dedicated mirror if requested; preserve `odd/tasks/auth-navbar-loading.md` and use the source rollback boundaries above.

## Skill resolution

Exact `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` and `C:/Users/Usuario/.config/opencode/skills/cognitive-doc-design/SKILL.md` read before work. Applied behavior-aligned tasks with colocated tests/evidence/rollback, advisory review sizing, answer-first structure and scannable acceptance/progress. No SDD, commit, remote, or review workflow launched.
