# Serve a same-origin MapLibre worker before map construction

Status: authorized implementation and offline verification completed on 2026-11-27. Parent read back preparation tracker/full mirror #166 and acknowledged the installed-v6 source filename adaptation. WORKER-01/02/03 are complete locally; browser/deployment verification and parent assessment remain pending.

Relative locator: `odd/tasks/maplibre-static-worker.md`
Full-document memory mirror: project `plataforma-emprendimientos`, topic `odd/maplibre-static-worker/tasks`.

## Objective

Automatically materialize the installed MapLibre worker under `apps/web/public` and configure its same-origin URL before either map constructs a native Map. Preserve existing lifecycle, map behavior and unrelated dirty work. A reported worker load failure motivates this fix; webpack/CSP remains a deployment hypothesis, not a verified deployed cause.

## Verified local evidence

- Baseline Git status: only `apps/web/src/components/map-explorer.ts` and `map-explorer.test.ts` are modified, with 66 additions and one deletion. Preserve the prior host-timer receiver fix and its regression exactly. Parent explicitly allows adjacent worker-only fixture changes in that test file.
- Web declares `maplibre-gl: ^6.17.0`; installed version is `6.17.0`. Its exports provide ESM `dist/maplibre-gl.mjs`, types, `./dist/*` and package metadata.
- The specifically requested source `maplibre-gl/dist/maplibre-gl-csp-worker.js` does NOT exist in this installed version. Resolution failed with `MODULE_NOT_FOUND`. Do not install, downgrade, fabricate that source, or silently claim it was copied.
- The actual installed worker is `dist/maplibre-gl-worker.mjs`, 520114 bytes. TypeScript AST inspection found no static module imports in that bundle. `dist/maplibre-gl-shared.mjs` is empty in this installed release.
- Installed declarations and a local ESM import confirm the named `setWorkerUrl(string): void` export. Installed `src/util/web_worker.ts:38-46,93-102` defaults to a worker next to `import.meta.url` and creates module workers for URLs not ending `.cjs`.
- Version-adapted implementation: copy the actual installed `maplibre-gl-worker.mjs` bytes unchanged to the requested final `public/maplibre-gl-csp-worker.js` filename. The `.js` destination still runs as a module under this installed worker factory. Record this filename adaptation explicitly; do not call the source a legacy CSP bundle.
- Both picker and explorer dynamically import MapLibre and reach `mountSizedMap`. Its line 26 contains the only native Map constructor found in bounded web source inspection; it currently does not configure a worker URL.
- `apps/web/next.config.ts` has StrictMode, tracing root and image remote patterns, but no CSP/header policy. No CSP directives were found in bounded web source inspection. Leave it unchanged; hosting/runtime headers are unknown.
- `apps/web/public` is absent. Root `.gitignore` already excludes generated directories but has no vendor-worker rule. Prefer a narrowly ignored generated worker plus automatic copying, rather than committing a 520 KB vendor bundle. The final file must nevertheless exist locally after implementation.
- Node is `24.13.0`, pnpm is `12.18.0`. A filtered web `exec` resolves cwd to `apps/web` and resolves MapLibre through its web dependency. Root `dev:web` and recursive dev/build delegate to web package scripts.
- Context7 current MapLibre documentation recommends `setWorkerUrl` before `new Map` and a same-origin worker under strict CSP. Exact 6.17.0 documentation was unavailable; installed types/source above verify this release. Current pnpm docs describe lifecycle controls; exact 12.18.0 docs were unavailable.

## Scope and constraints

Parent released the preparation checkpoint and authorized implementation, worker copying and focused local verification. No installs, dependency/lockfile changes, commits, environment/credential inspection, live remote services, SDD or review invocation. No inherited review consent applies to this candidate.

Keep implementation within web scripts/package scripts, the shared lifecycle and focused tests, plus one narrow generated-file ignore rule and tracking. Artifacts are English. Preserve current UI language, constructor-only WebGL fallback, positive-dimension mounting, recovery, resize, cancellation, nearby ownership, clustering, selection, attribution and cleanup.

Do not introduce a broad CSP where none exists. Only if an actual existing policy is discovered, minimally amend it within authorized `worker-src 'self' blob:`, `child-src 'self' blob:` and needed CARTO image/connect origins. No current evidence justifies changing Next config.

## Work units and acceptance

### WORKER-01 — Generate the installed worker on supported startup paths

Objective: guarantee a real same-origin worker without trusting installation hooks.

Scope: `apps/web/scripts/copy-map-worker.mjs`, web package scripts, a narrowly scoped generated-file ignore rule, focused script tests, and final generated public worker.

- [x] Resolve the dependency from the web package using Node module resolution, not pnpm store paths or a shell-specific copy command. Derive output paths from the script location, not caller cwd; create `public` recursively and fail clearly on a missing source.
- [x] Copy installed `dist/maplibre-gl-worker.mjs` unchanged to `apps/web/public/maplibre-gl-csp-worker.js`; explicitly document the v6 filename adaptation.
- [x] Add web `postinstall`, and explicitly chain the same script before `next dev -p 3000` and `next build`. Do not rely only on predev/prebuild or on pnpm install lifecycle execution. Root delegated commands must inherit this behavior.
- [x] Ignore only the generated worker file, not all public assets. Ensure the final copied file exists even though ignored.
- [x] Tests compare emitted bytes with the installed worker, remove/regenerate output in an isolated fixture, repeat copying idempotently, exercise non-web cwd, and cover missing-source failure. Assert dev/build chaining even when automatic pre/post hooks are bypassed.

Planned receipt: exact command/result, byte equality and regeneration scenario. No real Next dev/build execution is needed just to test the copy boundary; production build may fetch services and is not authorized in this preparation.

WORKER-01 receipt: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/scripts/copy-map-worker.test.ts`: 3 passed, zero failed/skipped, exit 0. Real child-process fixture runs covered alternate cwd, exact installed bytes, repeat copying, deleted-output regeneration, missing-source failure, and explicit dev/build shell chains with only Next replaced by a local verifier. `node apps/web/scripts/copy-map-worker.mjs`, the byte-equality command and `git check-ignore apps/web/public/maplibre-gl-csp-worker.js` all exited 0: final ignored asset exists with 520114 matching bytes. No actual server/build was started. Rollback boundary above remains applicable.

Rollback boundary: remove only the copy script/tests, its package-script invocations, narrow ignore rule and generated worker. Retain unrelated source and dependency versions.

### WORKER-02 — Configure both map paths before every native construction

Objective: remove implicit bundler-relative worker resolution from application map startup.

Scope: `apps/web/src/components/map-lifecycle.ts` and adjacent lifecycle/map fixtures and tests.

- [x] Call supported `library.setWorkerUrl('/maplibre-gl-csp-worker.js')` before `new library.Map` in the shared positive-dimension construction path. A version query using the supported version API is optional only if tested and necessary.
- [x] Keep configuration inside existing operational-error handling; do not classify worker/configuration failures as WebGL failure.
- [x] No constructor path may precede configuration, including delayed dimensions, failure, dispose/remount and simultaneous picker/explorer lifetimes.
- [x] Update all affected MapLibre doubles to provide the supported setter. Assert setter-before-constructor ordering through actual `mountSizedMap`, explorer session creation and picker binding lifecycle, not only source-string checks.
- [x] Preserve resource-error recovery, resize-on-load and exactly-once cleanup. Keep caller wiring assertions for the picker React component where no renderer is available.

Planned receipt: focused ordering/failure/remount tests plus existing map/location/nearby regressions. Browser worker loading remains a separate pending boundary.

WORKER-02 receipt: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/map-lifecycle.test.ts ../web/src/components/map-explorer.test.ts ../web/src/components/location-picker.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/map-style.test.ts`: 34 passed, zero failed/skipped, exit 0. Every harness constructor asserts a preceding setter; tests cover deferred dimensions, disposal before construction, constructor failure, successful remount, configuration failure (even a GPUInitializationError is operational), and overlapping actual explorer/picker-binding lifetimes. Existing resource recovery, source ownership and cleanup tests pass. Only worker setter stubs changed in existing adapter doubles; prior timer hunks remain unchanged. Script chain tests were additionally strengthened with a marker proving Next is not reached after copy failure; final combined run remains pending.

Rollback boundary: remove only worker configuration and corresponding test-double/assertion changes; preserve existing lifecycle behavior and baseline timer fix.

### WORKER-03 — Verify and hand off without claiming deployed resolution

Objective: provide reproducible local evidence and honest remaining boundaries.

- [x] Run ordinary focused tests and web nonincremental no-emit typecheck; record exact totals/exits and any fixes. Run whitespace checks and inspect final diff against the saved dirty baseline.
- [x] Read back this tracker and full mirror after each implementation unit, with receipts and next step.
- [x] Verify final ignored worker exists and matches the installed source bytes. Record its path and size, not its enormous vendor contents.
- [x] Leave deployed worker HTTP status/MIME/CSP, browser WebGL/raster rendering and actual picker/explorer interaction pending unless a separately authorized available harness verifies them. Do not equate mocks with browser proof.
- [x] Parent coordinates candidate assessment; no review consent or approval is assumed.

Rollback boundary: tracking-only receipts can be removed independently; verification must not mutate unrelated application behavior.

## Test configuration and commands

TDD is not explicitly enabled. Existing `odd/tasks/nearby-catalog.md:15`, `nearby-businesses-endpoint.md:32` and `whatsapp-analytics-product-gallery.md:23` specify ordinary regression mode. Current root/web manifests contain no TDD/test script, and `openspec/config.yaml` is absent. Test-framework presence is not a TDD mandate.

Runner: installed API-package `tsx` with Node `node:test`, using web tsconfig. Web has no test script or installed browser harness established by this preparation. Do not install one. Existing documentation records unavailable browser tools; this preparation did not re-probe them because browser execution is not needed for diagnosis.

Run from the repository root after the planned focused script test exists:

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/scripts/copy-map-worker.test.ts ../web/src/components/map-lifecycle.test.ts ../web/src/components/map-explorer.test.ts ../web/src/components/location-picker.test.ts ../web/src/components/nearby-discovery.test.ts ../web/src/components/map-style.test.ts
pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false
git diff --check
```

For generated-file verification after authorized copying:

```powershell
node apps/web/scripts/copy-map-worker.mjs
node -e "const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');const r=createRequire(path.resolve('apps/web/package.json'));const a=fs.readFileSync(r.resolve('maplibre-gl/dist/maplibre-gl-worker.mjs'));const b=fs.readFileSync('apps/web/public/maplibre-gl-csp-worker.js');if(!a.equals(b))process.exit(1);console.log(b.length+' matching bytes');"
git check-ignore apps/web/public/maplibre-gl-csp-worker.js
```

Do not run `pnpm install`, actual dev servers, service-backed endpoint tests or production builds. Commands above require fresh implementation receipts before being claimed as passed.

## Progress

| Item | Status |
|------|--------|
| Diagnosis | Complete locally; missing legacy source filename verified; deployed cause unverified |
| Baseline | Prior timer source hash unchanged; test hash matches baseline after removing only the worker setter stub |
| Tracker / full mirror | Full mirror #166 updated and read back after each unit |
| WORKER-01 | Implemented; 3 focused tests passed; generated worker exists and matches |
| WORKER-02 | Implemented; 34 focused map/location/nearby/style tests passed |
| WORKER-03 | Complete offline; final six checks all exited 0 |
| Browser/deployment | Pending; no live request or browser harness run |

## Next

Hand the candidate and tracker/full mirror #166 to the parent for assessment. Preserve the prior scheduler implementation and host-receiver regression exactly. Actual deployed worker HTTP/MIME/CSP, browser rendering and interaction remain pending; do not claim deployed resolution or review approval.

## Final verification receipt

After all application/script/test edits, the six exact commands in **Test configuration and commands** ran separately, foreground, in listed order:

| Command | Result |
|---------|--------|
| Six-file `tsx --test` command, including script and all five component suites | 37 passed; zero failed/cancelled/skipped; exit 0 |
| Web `tsc --noEmit --incremental false` | No diagnostics; exit 0 |
| `git diff --check` | No whitespace errors; exit 0; LF/CRLF warnings only |
| `node apps/web/scripts/copy-map-worker.mjs` | Exit 0 |
| Exact Node byte-equality command | `520114 matching bytes`; exit 0 |
| `git check-ignore apps/web/public/maplibre-gl-csp-worker.js` | Printed expected file; exit 0 |

No failing implementation test run occurred. Child-process fixtures use actual installed worker bytes; they verify startup-chain ordering and short-circuit on copy failure without launching Next. Map doubles exercise the production shared lifecycle and real explorer/picker binding logic, not a browser renderer.

Baseline SHA256 verification: `map-explorer.ts` remains `5483653951B834CD8E1C81D3E1C4138BE82D24841F6CFFDC7EC827B4B3D7975F`. Removing only the new `setWorkerUrl() {}` fixture stub from `map-explorer.test.ts` restores baseline hash `44F79D5F58FC336BD74EE63325187548E477D19E81B9BD46FCB40E015CEAFA28`, proving all prior timer regression bytes are preserved.

No Next config, dependency/lockfile, backend, SQL or UI changes. No installs, real dev/build servers, credentials/environment reads, live services, SDD, commits or native review. Existing rollback boundaries remain valid. Browser/deployment checks are pending, not N/A or passed.
