# Bounded auth loading and stable Navbar controls

Status: implemented; all required checks passed; browser/runtime proof gaps remain. Stable tasks: **T1–T3** (3 tasks). Full Engram mirror: project `plataforma-emprendimientos`, topic `odd/auth-navbar-loading/tasks`, observation #36.

Auth operations now have bounded, cancellable ownership; desktop/mobile auth slots render loading placeholders without blocking branding or navigation. Layout remains unchanged. ChunkLoadError diagnosis remains open without a browser trace and failing chunk URL.

## Scope and review path

Review T1 auth behavior/tests, then T2 presentation/tests, then T3 receipts. Authorized source paths: `apps/web/src/context/AuthContext.tsx`, `apps/web/src/components/Navbar.tsx`, minimal adjacent auth helpers/tests. Read-only API contract inspection is allowed; no backend/dependency/config changes or API module refactor. Preserve `AuthContextType`, callers, registration auto-login, and Spanish UI; English technical artifacts.

Keep `apps/web/src/app/layout.tsx` a server component and unchanged absent a demonstrated defect. Existing provider wraps Navbar/children correctly; no cycle was found in the prior investigation. Provider-in-server-layout composition is supported; this alone does not diagnose chunk delivery.

Preserve dirty `apps/web/src/components/NewBusinessForm.tsx`, `packages/shared/src/schemas/business.schema.ts`, and untracked `apps/web/src/components/NewBusinessForm.category.test.ts` byte-for-byte. No commits, remote operations, credentials, Supabase harness, `.next` deletion, SDD, or subagents. Parent owns final candidate review; no review commands here.

TDD was not explicitly enabled in inspected configuration; use ordinary isolated Node tests via existing API `tsx`, no runner/dependencies added. Tests belong with their behavior, not deferred to T3. CodeGraph has no checkout index; targeted reads were used. Review size of 400 lines is advisory: report overage, do not compress code or remove tests.

## T1 — Bound and cancel restoration and auth operations

- [x] Keep initial `user: null`, `token: null`, `isLoading: true`, client boundary and public API. No-token storage read stays synchronous in the post-hydration effect, performs zero fetches, and settles without an artificial delay.
- [x] Extract `context/auth-operations.ts`, used directly by the provider and isolated tests. One operation identity/controller protects all state/storage writes and finalizers; supersession/logout/unmount invalidates it. Effect cleanup and subsequent Strict Mode-style setup use distinct owners.
- [x] Apply an **8,000 ms** deadline per network request including JSON consumption, with timer/listener cleanup in `finally`. Race against cancellation so ignored fetch/body signals cannot keep the caller loading. Registration and its automatic login share an owner, each request separately bounded (up to two deadlines for registration).
- [x] Guard storage getter/access/set/remove; logout clears memory/loading before best-effort removal. Restore only a runtime-validated user from a successful response. Network/server/body/storage failures resolve unauthenticated, not loading, retaining persistence.
- [x] Inspect API middleware/controller/error envelope: errors use `{ success: false, error }`; 401 also covers profile lookup errors. Remove persistence only for 401 explicitly reporting `Invalid or expired token`, not profile/server/malformed failures. This follows the endpoint's invalid-auth classification; its middleware itself conflates upstream auth errors with invalid tokens, so frontend cannot independently prove upstream cause.
- [x] Adopt session-only successful login if storage set fails; attempt to discard the previous stored token, but do not claim persistence. If both set/remove are blocked, old storage may remain: memory is correct but persistence cannot be guaranteed by the browser. Spanish success/error return contract is unchanged; stale operations return failure, not stale success.
- [x] Add actual-helper tests covering no token, valid/invalid/inconclusive restoration, malformed JSON/profile, fetch/body deadlines, storage failures, logout/restore/login races, competing logins, cleanup/re-setup, and registration handoff/cancellation.

Acceptance: only validated user authenticates; no-token makes no request; owned requests settle loading within their deadline; obsolete writes/finalizers cannot overwrite current operations; logout cannot be reversed by late responses. Implemented and isolated tests pass; mounted React behavior is not independently exercised.

T1 proof: `pnpm.cmd --filter @plataforma/api exec tsx --test ../web/src/context/auth-operations.test.ts` initially passed 13/13, exit 0. After error-envelope/return-ownership refinement, combined T1/T2 checks passed 16/16. Added invalid-login/registration-rejection, throwing storage getter and timer-cleanup coverage before freeze; final combined run passed 19/19 (16 auth, 3 presentation), exit 0. All fetch/storage boundaries are local fakes; no service calls.

Rollback: restore only authored `AuthContext.tsx` hunks and remove `context/auth-operations.ts` / `auth-operations.test.ts`; preserve API/types/callers and all unrelated dirty work. No blanket checkout/reset.

## T2 — Stable desktop/mobile auth skeleton

- [x] Keep branding/desktop links/hamburger/mobile navigation outside auth loading. Both action areas now branch loading before authenticated/public state; no public-auth action flash during restoration.
- [x] Reserve a desktop `h-12` action slot (`19rem`, `21rem` at large widths) across skeleton/public/profile. Reduce medium-breakpoint nav spacing/action padding and retain profile-name truncation. Reserve mobile action area `min-h-[11rem]` for loading/public/profile states.
- [x] Reuse a small `components/AuthLoading.tsx` with two desktop rows and a mobile profile-plus-actions form; accessible Spanish status, decorative/nonfocusable shapes, `motion-safe:animate-pulse`. Preserve routes, profile/dropdown behavior, Escape/outside-click/route-close handling.
- [x] Add `AuthLoading.test.ts`: actual React server rendering verifies desktop/mobile status/geometry classes/noninteractive placeholders. A separate source assertion verifies both Navbar loading branches, independent branding/nav/hamburger, slot classes and truncation. This is not full Navbar mounted/rendered interaction proof.

Acceptance: loading changes only auth controls; reserved responsive slots avoid avoidable movement by construction; no measured geometry/CLS/keyboard/hydration pass is claimed. Browser checks at narrow/mobile/medium/large widths and long names remain open.

T2 proof: `pnpm.cmd --filter @plataforma/api exec tsx --test ../web/src/components/AuthLoading.test.ts` passed 3/3, exit 0. Combined command in the final receipt passed 19/19, exit 0, including the same 3 presentation tests.

Rollback: restore only authored `Navbar.tsx` hunks and remove `components/AuthLoading.tsx` / `AuthLoading.test.ts`; T1 can remain independently. Preserve pre-existing navigation and unrelated work.

## T3 — Required verification and structural layout check

- [x] Confirm server layout imports/provider placement; no demonstrated structural defect, no layout edit or speculative dynamic/provider/cache changes.
- [x] Normalize/freeze source, then run required commands foreground in repository root in the order below. Build forecast given by parent and repeated before launch; all commands passed, no required failures to attribute. No source edits after final check sequence.
- [x] Recheck protected baseline hashes and scoped diffs; `git diff --check` passed with LF/CRLF advisory warnings. Authored source/test diff is **684 additions plus deletions** excluding this task document: Navbar 14/12, AuthContext 24/149, helper 165/0, auth tests 268/0, skeleton 12/0, presentation tests 40/0. This exceeds the advisory review size honestly; tests were not removed or compressed. Task file/full mirror updated and read back.

| Required command (foreground, repository root) | Observed result / exit |
| --- | --- |
| `pnpm.cmd --filter @plataforma/shared build` | `tsc -p tsconfig.json`, no diagnostics; exit 0 |
| `pnpm.cmd --filter @plataforma/api typecheck` | `tsc --noEmit`, no diagnostics; exit 0 |
| `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | No diagnostics; exit 0 |
| `pnpm.cmd --filter @plataforma/web build` | Next.js 15.5.29 compiled in 11.2s, generated 10/10 pages, completed traces; exit 0 |
| `pnpm.cmd --filter @plataforma/api exec tsx --test ../web/src/context/auth-operations.test.ts ../web/src/components/AuthLoading.test.ts` | 19 passed, 0 failed; exit 0 |
| `pnpm.cmd --filter @plataforma/api exec tsx --test ../web/src/components/NewBusinessForm.category.test.ts ../web/src/components/admin/moderation.test.ts src/modules/business/business.moderation.test.ts` | 14 passed, 0 failed; exit 0 |
| `git diff --check` | Passed; LF/CRLF advisory warnings only; exit 0 |

Protected baseline `git hash-object` results matched before/after implementation: NewBusinessForm `0efa7ecfed7a02a308fecf9f4875c8564a14fa36`; shared schema `a22e6b90881ebba5c3f9a9f40daf146ea9f8feb4`; untracked category test `bfec6bb06911dd8826e1e27bf8d61585cdd95d46`. Git status shows only those pre-existing dirty paths plus the six authorized source/test files and this document. Layout/types/API/config/dependencies unchanged; build artifacts were generated normally, not deleted.

Acceptance: all required checks must pass for implementation-check success; failures mean partial status. Build/type success does not prove ChunkLoadError fixed. No browser trace/failing chunk URL, mounted provider/Strict Mode execution, measured responsive geometry/CLS, keyboard/focus, or live-service proof exists. Runtime boundaries exist: these are disclosed gaps, not N/A. Do not run `test-endpoints.ts`, use credentials or probe remote services.

Rollback: remove only T3-authored verification additions; use T1/T2 boundaries for source rollback. Layout has no authored change. Preserve all existing tests/dirty files.

## Next step and skill resolution

Hand final normalized source to the parent for candidate-bound review. Required implementation checks are complete (33 local tests total); browser/mounted behavior and ChunkLoadError root cause/resolution remain open pending actual trace evidence. Do not reuse any prior candidate review as approval for these bytes.

Skill resolution: exact `work-unit-commits/SKILL.md` and `cognitive-doc-design/SKILL.md` read before both planning and implementation. Applied behavior-aligned tests, explicit evidence/rollback, answer-first structure and scannable acceptance. No commits or SDD workflow.
