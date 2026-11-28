# Global Spotlight search

Status: T1/T2/T3 locally verified. Parent read the complete preparation tracker and mirror #193 and authorized implementation, one writer. Parent review remains separate.
Local locator: `odd/tasks/global-spotlight-search.md`.
Full mirror: project `plataforma-emprendimientos`, topic `odd/global-spotlight-search/tasks`.

## Objective and scope

Provide global accessible Cmd/Ctrl+K public discovery because homepage text filtering is local and category query links are currently inert. Change web feature files and this tracker only. Preserve pending backend search/API/shared types. No SQL, dependencies/config, installs, services, credentials/environment reads, remote operations, builds, commits, SDD, or review certification.

English code/docs/tests; explicit Spanish UI. Exact placeholder: `Buscar emprendimientos, productos, historias o barrios...`; trigger `Buscar...`, Mac `⌘K`, otherwise `Ctrl K`.
Exact overlay: `fixed inset-0 z-50 bg-deepInk/80 backdrop-blur-md`.
Exact panel: `max-w-2xl w-full bg-carbon border border-slateVeil rounded-2xl shadow-2xl overflow-hidden`.

## Evidence and decisions

- CodeGraph consulted before source exploration/edits; bounded reads only for omitted ranges/config/tests. `skill_resolution: paths-injected`; both required skills read.
- Navbar persists inside AuthProvider; controller goes outside auth branches; portal body avoids sticky/backdrop stacking. Preserve reserved desktop/mobile auth geometry and logout flow.
- API_BASE normalizes `/api/v1`. Search is public, credentials omitted, no auth token. Endpoint envelope: `{ success: true, data: { businesses, categories } }`, q trimmed length 2-80, limit 8.
- Business RPC is opaque JSON[]: accept required nonblank name/slug and optional known public nested category/logo/tagline/modality, never invented flat/rank fields. Deployed projection/semantics are unverified.
- Homepage category directory must map slug to ID, including empty categories. useSearchParams behind Suspense avoids making the entire route dynamic. Native history chips preserve other params/back-forward; do not remount/reset nearby location/radius, text or map/grid state.
- Existing location modal demonstrates focus trap/restore and saved body overflow. Search removes its dialog immediately on close (no retained exit focus targets); entry uses Framer Motion/reduced motion.
- Installed node:test/tsx/SSR only; no browser interaction certification. Ordinary functional checks, no RED-first claim.

## T1 — Public search boundary

State: locally verified. `spotlight-search.ts` and adjacent test added. Focused tests 8/8; web strict typecheck exit 0, no diagnostics; first run passed. No RED-first claim.
- [x] Minimal runtime projection, safe paths/images, public request.
- [x] 250ms debounce, immediate input invalidation, abort plus fetch/JSON/error generation guards, disposal.
- [x] Five deduplicated valid recent queries, guarded storage, rerun/clear boundary (UI follows in T2).
- [x] Deterministic deferred/timer tests for boundaries, stale results, errors, URLs and storage.
Runtime: mocked fetch/timers/storage, no live API. Rollback: new search boundary/tests only.

## T2 — Global dialog and trigger

State: locally verified. Added CommandSearchModal/dialog focus adapter and tests, minimal Navbar wiring; branding wordmark hides at constrained widths rather than altering reserved auth slots. Combined T1/T2 tests 14/14, strict web typecheck exit 0, first run passed.
- [x] Permanent global shortcut; portal; true outside/Escape close; route/query close; exact classes/placeholder/badge; responsive Spanish feedback.
- [x] Grouped category/business/recent list, flattened arrow/Enter selection, valid active descendant, IME/repeat guards, safe decorative logos and known modality badges.
- [x] Named dialog/combobox/listbox, autofocus, Tab/focusin containment, connected focus restore, overflow cleanup, no exit focus retention.
- [x] Actual helper/SSR/wiring tests; preserve auth branches and geometry.
Runtime: offline helper/SSR/wiring, not a mounted browser. Rollback: new dialog/helper/tests and minimal Navbar integration.

## T3 — Category navigation and regressions

State: locally verified. Added validated category directory/query helpers/tests and homepage/catalog integration.
- [x] Directory validation/load alongside businesses; Suspense query consumer; slug->ID, explicit recoverable unknown slug; chips/native history/back-forward wiring.
- [x] Preserve nearby/map/text state and request generation behavior; meaningful encoded category/business navigation. Offline nearby session checks preserve location/radius across query snapshots.
- [x] Focused feature tests, existing auth/nearby/map regressions, strict web typecheck, diff/scope/size receipt.
Runtime: offline production helpers and source wiring; browser acceptance pending. Rollback: homepage/catalog category URL integration and adjacent tests only.

## Verification

Preparation: tsx 4.23.15 / Node 24.13.0, auth tests 7/7, strict nonincremental web typecheck exit 0. Backend dirty work preserved.
Final commands from repository root:

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/lib/spotlight-search.test.ts ../web/src/components/CommandSearchModal.test.ts ../web/src/components/catalog-category.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/AuthControlsTransition.test.ts ../web/src/components/AuthLoading.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/map-explorer.test.ts ../web/src/components/map-lifecycle.test.ts
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
git status --short
git diff --stat
```

Final receipt: feature tests 22/22 (10 search boundary, 7 dialog/helper/SSR/wiring, 5 category), regression tests 41/41, all zero failed/cancelled/skipped/todo; both commands exit 0. Strict nonincremental web typecheck exit 0 without diagnostics. Tracked diff whitespace check exit 0; new-file no-index whitespace checks emitted no whitespace diagnostics, only LF/CRLF notices. No source changes followed final passing checks.

Corrections during T3 normalization: capture the return focus target before React autoFocus, pass it through dialog cleanup; restart non-null category requests during StrictMode effect replay instead of retaining an applied-category suppression ref; reject unpaired Unicode slugs; retain global timer/fetch receivers; prevent shortcut repeats' browser default without repeated toggles. Added offline checks. The timer test initially produced TS2352 twice (Node __promisify__ and DOM/Node overload mismatch); fixed with a reversible Reflect.set host fixture, not production casts. No test failures remain.

Scope/size: only three existing web files modified (page, CatalogExplorer, Navbar), seven new web source/test files, and this tracker authored. Pending API/shared/backend tracker unchanged by this task. Web: 885 additions and 27 deletions = 912 authored changed lines, including tests; 834 lines in new files. Natural size reported, not compressed; no commits created. T1/T2/T3 rollback boundaries above remain independent of backend changes.

## Next

Parent reviews this candidate and the full mirror #193. Actual deployed RPC projection/search semantics, mounted focus/keyboard/screen-reader behavior, animation/layout/mobile sizing and real browser back-forward/route transitions remain unverified. Offline helper/SSR/wiring tests do not certify those browser behaviors. No build, install, server, live service probe or review PASS is implied.
