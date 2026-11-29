# Ephemeral drops — web experience

Status: WEB-DROP-01 through WEB-DROP-04 locally complete; parent review pending.
Local locator: `odd/tasks/ephemeral-drops-web.md`.
Memory mirror: project `plataforma-emprendimientos`, topic `odd/ephemeral-drops-web/tasks`.

## Objective and rationale

Expose temporary business announcements across discovery, profiles and owner management using the existing Dark Void visual language. Preserve metadata through validation and keep expiry consistent without requiring a page reload.

## Authorized scope and constraints

- Change only `apps/web` application files and this feature tracker. Preserve all pre-existing API changes and the separate API review transaction.
- No database/shared/backend changes, dependencies, installs, remote operations, credentials, commits or SDD.
- User explicitly requests Spanish UI labels; use neutral Spanish for this feature's UI, English technical artifacts/comments.
- Use existing Dark Void tokens, semantic controls, accessible status/error messages, reduced-motion support and safe text rendering.
- Missing legacy metadata must not break existing businesses. Invalid or expired timestamps must not produce active indicators.
- `/businesses/me` has no drop enrichment. Recover approved-business state through public `/drops` without profile-view side effects. For non-approved businesses, disclose unavailable public state rather than claiming no active drop; retain successful mutation state.
- Local expiry is observable offline; remote early cancellation/replacement is known only after refetch. Creation remains non-atomic in the existing backend.
- TDD mode: ordinary checks, not explicitly enabled; source: current mapper/config evidence. Runner: installed API `tsx` with web tsconfig. Tests alone do not enable TDD.
- About 400 authored lines per work unit is advisory only. Never compress or omit tests to meet it.

## Tasks

- [x] WEB-DROP-01 — Add web-local contracts, nested/flat normalizers, expiry/countdown lifecycle and transport tests. Acceptance: legacy omissions supported, strict expiry boundary, no hydration-dependent initial markup, nearby conversion preserves fields, no-store reads and authenticated mutations.
- [x] WEB-DROP-02 — Add map halos and popup countdown, catalog toggle, card badges and public profile banner. Acceptance: retained markers update and expire, no root-transform animation, reduced motion honored, nearby distance ordering retained, consistent grid/map filtering, accessible text and controls.
- [x] WEB-DROP-03 — Add owner dashboard widget with current status/countdown, validated title/description/duration form and immediate create/end state. Acceptance: bearer auth, scoped business/drop IDs, stale requests/session changes guarded, actionable errors, honest unavailable non-approved state.
- [x] WEB-DROP-04 — Run functional/type checks, inspect scope, and synchronize delivery evidence and memory. Parent owns native review at deliverable boundary.

## Verification

Run focused new suites and applicable existing suites using:

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-drops.test.ts ../web/src/components/owner-drops.test.ts ../web/src/components/DropBadge.test.tsx
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-explorer.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/catalog-category.test.ts ../web/src/lib/spatial-images.test.ts ../web/src/lib/business-detail.test.tsx
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

Adapt proposed new suite filenames only to actual implementation, recording exact commands and results. Normalize before final verification. Do not start services or live API mutation scripts. Browser visual/hydration/keyboard checks and live deployed API behavior remain unverified unless actually performed.

## Progress and recovery

- WEB-DROP-01: web-local nested/flat contracts, offset-preserving expiry, cancellable/restorable clock, no-store public detail/list/spatial/feed and explicit Bearer mutations implemented.
- Observed: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-drops.test.ts ../web/src/components/owner-drops.test.ts` — 8 passed, 0 failed.
- Runtime boundary: injected fetch and clock fakes only; live services and browser checks not run.
- WEB-DROP-02: retained native marker halo/avatar updates, exact stationary expiry, React popup countdown, active-only catalog toggle, luminous card badge and profile banner implemented. Nearby server membership/distance order preserved; online rail uses current catalog state. Focus/pageshow/visibility restoration refetches discovery/public feed.
- Observed: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/business-drops.test.ts ../web/src/components/DropBadge.test.tsx ../web/src/components/map-drops.test.ts ../web/src/components/map-lifecycle.test.ts` — 20 passed, 0 failed.
- Earlier 15-test adapter/markup run: 10 passed, 5 failed (classic JSX React import and expanded browser-host fake requirements); corrected and superseded by the 20-pass run. Browser hydration is not proven by server markup.
- WEB-DROP-03: dedicated dashboard card, scoped cancellable/generation-guarded controller, mutation-response state before safe public reconciliation, validated form, countdown/end action and honest non-approved limitation implemented. Local write events refresh mounted discovery/banner consumers.
- Observed: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/owner-drops.test.ts` — 8 passed, 0 failed, including ignored aborts, session/business disposal, non-approved feed limitation and retryable errors.
- WEB-DROP-04: validated UTF-8, consistent line endings, no BOM and final newlines for all 25 authored files (24 web files plus tracker). No normalization rewrite was needed. Final required checks passed.
- Final focused command from Verification: 16 passed, 0 failed. Final regression command from Verification: 38 passed, 0 failed.
- Additional command: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-drops.test.ts ../web/src/components/map-lifecycle.test.ts` — 14 passed, 0 failed. Includes stationary native-session retention/expiry, source filtering and disposal.
- Final `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false`: exit 0, no diagnostics. Final `git diff --check`: exit 0; Git emitted only existing LF-to-CRLF policy warnings.
- Intermediate failures also resolved: first required regression run 32/37 (browser fake capabilities, old current-state wiring assertion, explicit undefined metadata keys); later 37/38 (obsolete nearby early-return source assertion after online-rail freshness fix); one TypeScript error in the new fake map type was corrected. These are superseded by the final 68/68 tests and clean type check.
- Freshness refinement: mount/SPA remount and restored focus refresh the catalog even for the unfiltered category. Nearby spatial membership/order remains server-owned; independent public category requests keep the online rail fresh while nearby mode is active.
- Scope audit: only authorized web paths and this tracker were written. All pre-existing API sources/tests and the API tracker were left untouched. No installs, services, live calls, credentials, remotes, commits or SDD.
- Advisory size: web-only authored additions 902 + deletions 54 = 956 lines, including tests; no tests or readability were removed to reduce the advisory review budget.
- Skill resolution: exact requested `C:\Users\Usuario\.config\opencode\skills\work-unit-commits\SKILL.md` read before exploration/writes; work units performed sequentially, with tests retained. CodeGraph used first; targeted reads filled omitted/truncated source and test harness gaps.
- Rollback boundary: web-local drops utilities/components, contract extensions and associated discovery/dashboard integration/tests; preserve existing API implementation and unrelated behavior.
- Next step: parent-owned RDD/native review and optional browser/live verification. Existing separate review lineage pending missing immutable context is preserved, not restarted or consumed here.
- Read back local tracker and full mirror before implementation; update full mirror after each observed completed task.

## Work-unit rollback boundaries

- WEB-DROP-01: `src/lib/business-drops.ts`, `src/lib/use-drop-clock.ts`, `src/lib/business-drops.test.ts`, drop-only changes in `src/lib/api.ts`, `src/lib/map-businesses.ts`, `src/lib/nearby-businesses.ts` and `src/types/business.ts`, plus transport portions of `src/components/owner-drops.ts` and its test. Paths are relative to `apps/web`.
- WEB-DROP-02: `src/components/DropBadge.tsx`, `DropBadge.test.tsx`, `map-drops.test.ts`, drop-only discovery/card/profile/map integrations and their affected web regression tests.
- WEB-DROP-03: `src/components/OwnerDrops.tsx`, controller portions of `owner-drops.ts` and its tests, dashboard integration and local-write refresh listeners.
- WEB-DROP-04: verification evidence in this tracker and final affected test harness/assertion updates; no independent runtime behavior.
- Runtime harness evidence is injected fetch/clock/native-map fakes and server-rendered markup only. Actual browser visuals, hydration, keyboard/focus behavior and live/deployed API behavior are unverified. Cross-client early cancellation/replacement is not real-time; restoration/refetch is required.
