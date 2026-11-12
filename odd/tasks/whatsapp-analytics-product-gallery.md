# WhatsApp analytics and product gallery

Status: T1–T3 implemented and locally checked; T4 local verification and documentation completed. Local implementation was explicitly authorized. Initial planning performed no source writes, tests, builds, migrations, or runtime checks; implementation evidence is recorded separately below. SQL/Storage integration, mounted-browser proof, and parent review remain pending; this is not production certification.

Mirror locator: Engram project `plataforma-emprendimientos`, topic `odd/whatsapp-analytics-product-gallery/tasks`. The mirror must contain this entire document, not a summary.

## Objective

Let owners see existing profile views and raw WhatsApp CTA clicks, manage up to five product images, and present an accessible public gallery without delaying WhatsApp navigation. Keep existing Spanish UI; write technical artifacts in English.

## Problem and why

The public detail controller already records profile views, but those views alone do not show contact intent. Owners need click counts alongside views and product images that explain their offering. A click is not a conversation, lead, sale, or unique visitor: report it honestly as a raw CTA event. The click/view ratio is an indicative ratio, not verified sales conversion or attribution.

## Baseline and exploration evidence

- Root: `C:/Users/Usuario/Downloads/Desarrollo/plataforma-emprendimientos`; initial `git status --short` was clean.
- Read the exact `cognitive-doc-design` and `work-unit-commits` skills before planning. No SDD workflow is being created.
- CodeGraph reported no checkout index; targeted repository reads were used without initializing tooling.
- `apps/api/src/modules/business/business.routes.ts` mounts business endpoints at `/api/v1/businesses`; authenticated `/me` precedes public `/:slug`.
- `business.controller.ts` filters public details to APPROVED and increments views through an RPC with a missing-migration read/modify/write fallback. Preserve existing semantics; this counter is not unique visitors and the fallback is not concurrency-safe.
- Existing SQL location: `apps/api/sql/0001_atomic_increment_views.sql`. Existing upload controller handles logo/cover, verifies image buffers, and delegates storage; gallery lifecycle requires additional ownership and compensation handling.
- Root/API/web/shared package manifests and bounded repository configuration search found no configured TDD mode or setting enabled. Use ordinary functional checks; do not claim RED or mandatory red-first execution. API already declares `tsx`; use it without installing a runner.
- Exploration establishes planning context only, not proof of feature behavior. No check results from other tasks are evidence for this change.

## Authorized scope and constraints

Authorized implementation scope: `apps/api`, `apps/web`, shared types under `packages/shared`, and SQL migrations under `apps/api/sql`, plus this tracking document and its full Engram mirror. The same writer is authorized to continue T2 then T3 after T1; T4 remains for consolidation. Adjacent functional tests belong with the behavior they verify.

Current authorization permits local implementation and installed-tool checks only. No remote operations, credential inspection/use, installs, dependency or tool setup, commits, pushes, PRs, or SDD initialization/artifacts. Preserve unrelated work. Do not execute a database migration, even against an assumed local database, without explicit destination and credential/session authorization. Do not use ambient authenticated sessions to discover the destination.

Review guidance: approximately 400 authored added/deleted lines per task is advisory, not a cap. Keep T1–T4 stable, report honest overages, and do not artificially split tasks, minify code, remove useful tests/comments, or fabricate commit/PR activity to meet the guideline.

## Required behavior and contracts

All endpoint paths below are relative to `/api/v1/businesses`.

| Boundary | Required contract |
| --- | --- |
| Public click | `POST /:id/click-whatsapp`; validate business ID, accept raw CTA events only for APPROVED businesses, and never trust client-supplied counts or timestamps. |
| Owner analytics | Authenticated `GET /me/analytics`, registered before `GET /:slug`; resolve ownership from the session, never a client owner ID. Return `views_count`, `total_whatsapp_clicks`, and `gallery`. |
| Public gallery | Include only gallery data belonging to the APPROVED public business; deterministic `display_order` with a stable tie-breaker. Do not expose storage deletion metadata or owner analytics publicly. |
| Owner gallery | Owner-only `POST /:id/gallery` and `DELETE /:id/gallery/:imageId`; authenticate and verify ownership of both business and image before storage mutation. ADMIN status alone is not owner permission. |
| Click delivery | A nonblocking, best-effort request using `keepalive: true` from the actual WhatsApp CTA; do not await it, prevent navigation, or surface tracking failure as a navigation failure. Handle rejected promises. |
| Metrics | Total raw clicks, existing views, and an explicitly labeled click/view ratio. For zero views show an honest unavailable/zero-denominator state, never NaN/Infinity or fabricated conversion. Ratios may exceed 100%; do not clamp or imply unique users. |

Persistence requirements:

- `whatsapp_clicks`: `business_id` foreign key and server-generated `created_at`; index for business-scoped aggregation. Do not add visitor identity or deduplication semantics to raw events.
- `business_gallery`: `id`, `business_id`, `image_url`, nullable `caption`, `display_order`, and a trusted storage object path such as `storage_path` for deletion. Add suitable foreign keys, indexes, and bounded validated values.
- Enforce at most five images per business in the database under concurrent writers, not an application count followed by insert. Use a serialized per-business transaction/lock or equivalent database invariant covering every insert path. Reject overflow clearly and preserve stable ordering.
- Apply appropriate grants/policies and authenticated API ownership checks; privileged database access must not bypass intended API privacy. Public reads and click inserts must enforce APPROVED status at the persistence boundary where necessary to avoid check/write races.
- Generate scoped storage paths server-side. Do not derive deletion targets from arbitrary URLs or accept client-selected paths. Validate multipart field/count, byte size, actual image signatures, caption limits, IDs, and ordering input; reject unsupported/unsafe payloads before storage writes.
- Storage and SQL are not one transaction. Compensate a successful upload if row insertion fails, including a concurrent sixth-image rejection. For deletion, choose and document an ordered, retry-safe strategy that does not leave an active row pointing to a deleted object; handle row/object failures and missing objects explicitly. Record cleanup failures for recovery without leaking credentials or unsafe paths.

## Acceptance checklist

- [ ] APPROVED-only public click and gallery access; unknown, PENDING, and REJECTED businesses cannot produce public click rows or gallery exposure.
- [ ] Unauthenticated analytics/mutations are rejected; another owner cannot read analytics or mutate a gallery, including by mixing a business ID and unrelated image ID.
- [ ] Raw events aggregate correctly, existing views remain meaningful, zero views are handled honestly, and counts are not described as unique people or sales.
- [ ] Navigation still works immediately with delayed, rejected, or failed tracking requests; one CTA activation does not accidentally double-submit through duplicate handlers.
- [ ] Five-image limit holds under concurrent requests at the DB boundary; failed uploads/inserts/deletes have explicit safe recovery behavior.
- [ ] Public gallery and lightbox support keyboard operation, accessible names/alt text, Escape, focus containment/restoration, and reduced motion where applicable.
- [ ] Owner manager has loading/error/empty/upload/delete/limit states; stale sessions and concurrent mutations cannot overwrite current state.
- [x] Focused functional evidence stays with T1–T3. T4 records exact results, pending browser checks, and migration instructions without unauthorized execution.

## T1 — Persistence and backend

State: implemented; required T1 local checks passed. Dependency: none. DB execution is pending, not proven by mocks.

- [x] Add additive SQL migration(s) for click events, gallery metadata, business-scoped indexes/policies, and concurrency-safe maximum-five enforcement. Define rollback and failure behavior without weakening existing data access.
- [x] Extend shared database/response types as needed. Add validated click, owner analytics, gallery upload, and gallery delete handlers and route wiring; register `/me/analytics` before `/:slug`.
- [x] Preserve existing public detail/views, owner business editing, moderation, and logo/cover behavior; add approved-only public gallery projection without exposing private metadata.
- [x] Implement safe storage path handling, ownership-before-upload, image validation, upload compensation, and retry-safe deletion/recovery.
- [x] Add adjacent functional tests for auth/ownership, route precedence, validation, APPROVED gates, aggregation/empty data, gallery ordering, overflow, and storage/DB failure paths. Mocked DB tests do not prove real SQL locking or policies.

Done when: persistence contract and API behavior are implemented and locally checked, with DB concurrency/policy execution explicitly pending unless separately authorized. Record exact test command/results and migration filenames.

Rollback boundary: only this feature's migrations, backend handlers/routes/validation/storage additions, shared type additions, and their tests. Do not remove existing views, owner, upload, or moderation behavior; document destructive rollback risk for newly collected events/images.

### T1 implementation and continuation contract

| Endpoint | Request and response |
| --- | --- |
| `POST /:id/click-whatsapp` | Public UUID path; no body or empty JSON object. Reject client event fields. `202 { success: true, data: null }`; non-approved/unknown `404`, invalid input `400`, burst limit `429` with `Retry-After: 60`. |
| `GET /me/analytics` | Bearer session; newest owned business using the same resolution as `/me`. `200 { success: true, data: { views_count, total_whatsapp_clicks, gallery } }`; no owned business gives `data: null`. Private/no-store and Authorization Vary also apply to authentication errors. |
| `POST /:id/gallery` | Bearer session; owner check before Multer. Multipart exactly one `image` file plus optional `caption` text (trimmed, at most 200 characters; empty becomes null). JPEG/PNG/WebP only, matching signature/MIME, at most 5 MiB. Unknown fields, multiple files, or client ordering/path are rejected. `201 { success: true, data: image }`; overflow/cleanup capacity `409`, oversized file `413`. Upload one file per request. |
| `DELETE /:id/gallery/:imageId` | Bearer session; owner and scoped image UUID. `200 { success: true, data: { id } }`; absent/wrong business/image/owner `404`. Retry the same image ID after cleanup failure; a completed deletion retried later returns `404`. |
| `GET /:slug` | Existing APPROVED-only detail and view increment, plus ordered `gallery`. Safe image shape everywhere: `{ id, image_url, caption, display_order }`. Order by `display_order`, then `id`. No storage deletion metadata or owner click totals in public detail. |

Errors retain `{ success: false, error }`. New normal reads fail explicitly if migration 0002 is absent, not as fabricated zero analytics or an empty gallery. No reorder/caption-edit endpoint was added. Shared exports: `BusinessGalleryImage`, `BusinessAnalytics`; database types were extended manually from the prepared SQL (no remote generation). The gallery insert RPC returns explicit JSON to avoid composite-row serialization assumptions.

Public abuse protection is bounded and process-local: 30 requests per socket address per minute and 600 total per minute, expiring entries, maximum 2,000 entries, fail closed at capacity. Forwarded headers are not trusted; IPs are not persisted or logged as analytics identities. This is not distributed rate limiting or event deduplication. A reverse proxy can collapse visitors onto one socket address; deployment-specific edge limits/proxy configuration require separate operational verification.

### T1 migration, storage, failure recovery, and rollback

- Prepared only: `apps/api/sql/0002_whatsapp_gallery.sql`, after existing schema and `0001_atomic_increment_views.sql`. Requires Supabase PostgreSQL roles `anon`, `authenticated`, `service_role`, UUID generation, and existing `public.businesses`. No SQL/DB command was executed. Confirm backup, authorized destination/session, and schema-cache refresh before applying through the deployment's migration mechanism; this repo has no migration runner.
- The five-slot `CHECK (display_order between 0 and 4)` plus `UNIQUE (business_id, display_order)` bounds every insert/update path, not only API count checks. The allocation RPC locks the business, rechecks session-derived ownership, and chooses the first free slot. Tombstones retain slots until object/row cleanup finishes. Both click insert and safe public gallery RPC lock the APPROVED business against status changes for their transaction. Click aggregation uses an exact business-scoped count; event timestamps/IDs are server generated.
- New tables have RLS with no direct client policies/grants: reads are service API only. Client and PUBLIC EXECUTE privileges are revoked; SECURITY DEFINER functions use an empty search path and schema-qualified tables, and grant execution only to service_role. Service_role has SELECT on events, and SELECT/UPDATE/DELETE on gallery; inserts go through the owner/status-gated functions. Existing businesses, counters, grants, and logo/cover code are unchanged.
- Gallery uses the existing public `business-assets` bucket, which must already exist and be public; gallery does not create or reconfigure buckets. It writes only server-generated `gallery/<business UUID>/<image UUID>.<canonical extension>` with `upsert: false`. SQL ties the path to both IDs; deletion checks a strict scoped path, never a client URL. API approved-only projections do not make public bucket URLs confidential or revoke previously known URLs. Do not upload confidential images; bucket policies and real Storage behavior remain unverified.
- Upload before insert: compensate definite SQL/PostgREST rejection, including sixth-image overflow. If compensation fails, return an explicit failure and log only business/image IDs for recovery. Ambiguous transport outcomes may have committed: retain the object, log IDs, and ask clients to refresh, rather than deleting an object referenced by a committed row. Upload failure/possible orphan is also logged. Process crashes between Storage and SQL can leave orphans; there is no background sweeper.
- Delete order: scope/verify row and trusted path, persist `deleted_at`, remove object, then delete metadata. Failed tombstone write never removes an object. Storage or final row failures leave a hidden retryable tombstone; never restore it as active. A successful empty Storage removal means already absent and allows retry to finish. Other Storage errors are failures, not guessed missing-object success. Tombstones are hidden from normal reads; retain the failed image ID in frontend error state for retry. After reload or a crash, operator recovery may be needed.
- Recovery after separate authorization: inspect logs by business/image IDs and corresponding scoped DB row/object. Retry tombstone deletions as the owner, or reconcile tombstones with trusted metadata as an operator. Before deleting an orphan, confirm the insert transaction has finished and no active row references it; ambiguous outcomes must not be blindly cleaned. Derive only scoped canonical paths, never arbitrary client URLs. Orphan scans, cleanup, and real Storage error semantics are pending integration work.
- Rollback: revert only T1 additions in business routes/controller and shared types; remove `business.analytics.ts`, `business.gallery.ts`, their new test, and prepared migration if not applied. If applied, back up events/metadata, clean objects through authorized Storage operations, then use the SQL file's destructive drop order. Dropping metadata loses events/captions and does not delete bucket objects; do not drop the existing businesses table, view function, or bucket.

### T1 observed evidence

Final checks from repository root, after the last source edit:

| Exact command | Observed result |
| --- | --- |
| `pnpm.cmd --filter @plataforma/shared build` | `tsc -p tsconfig.json`, exit 0. |
| `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts` | 24 passed, 0 failed, exit 0 (20 new engagement tests plus 4 existing moderation tests). |
| `pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false` | No diagnostics, exit 0. |
| `pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false` | No diagnostics, exit 0. |
| `git diff --check` | Exit 0; LF/CRLF advisory warnings only. Repeated after final tracking update. |

These are ordinary functional tests, not a claimed RED cycle. First test run: 18/21 passed; fixed mock deletion projection handling and duplicate fixture object paths. Initial API type check found a BlobPart typed-array fixture incompatibility; copied to an ArrayBuffer-backed Uint8Array. Second run passed 21/21; then added concurrent HTTP overflow, ownership recheck, and JPEG/WebP acceptance coverage. Final run passed 24/24. Expected cleanup/ambiguous-outcome log lines come from injected failure tests, not live failures.

The tests execute actual Express routes on isolated loopback with mocked Supabase Auth/DB/Storage, no credentials or live services. They cover route/auth/ownership ordering (including ADMIN and mixed IDs), payload validation, approved clicks, totals/newest-owner/order/no-store, public projection/view increment, migration errors, fifth/sixth and concurrent-response compensation, ambiguous writes, and all deletion stages. Mock scheduling is not PostgreSQL concurrency/policy or actual Storage proof. Existing owner editing and logo/cover handlers were not rewritten; moderation regression tests pass. No web checks were run in T1 because web code is untouched; T4 still owns the complete three-package verification.

Size: 865 authored added/deleted source/migration/test lines, excluding this tracking document: tracked changes 106; migration 96; analytics 65; gallery 159; tests 439. This exceeds the advisory 400-line guideline to keep security, recovery, shared contracts and tests coherent; no minification/test removal or commits were used to hide the overage. `git diff --no-index --numstat -- NUL <new file>` reports additions with its expected difference exit code 1; it is size evidence, not a failed functional check.

Skill resolution: `paths-injected`; read exact `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` and `C:/Users/Usuario/.config/opencode/skills/cognitive-doc-design/SKILL.md` before work. Context7 Supabase documentation checked SECURITY DEFINER/search_path/grants, public URLs, uploads without upsert, and path-based removal. CodeGraph absence was already established by the parent; targeted-read fallback used without retries/index initialization. No SDD, native review, dependency changes, installs, commits, remotes, migrations, or service builds were performed.

## T2 — Public tracking and accessible gallery lightbox

State: implemented; T2 local checks passed. Dependency: T1 contracts. Native modal/browser interactions remain unverified.

- [x] Extend typed public data/API helpers and actual public business page under `apps/web/src/app/emprendimientos/[slug]` with ordered gallery presentation and safe broken-image/empty behavior.
- [x] Wire the existing WhatsApp CTA to the nonblocking keepalive click request while preserving the original safe WhatsApp URL/navigation and keyboard activation.
- [x] Build accessible lightbox controls, selected-image description, Escape handling, focus containment/restoration, and reduced-motion behavior without new dependencies.
- [x] Add functional tests alongside behavior for CTA delivery/failure isolation, gallery ordering/empty data, selection/navigation boundaries, and feasible accessibility markup/state. Do not present static rendering as mounted browser proof.

Done when: public gallery uses approved-only data and tracking never blocks contact navigation; functional evidence is recorded and unexecuted browser interactions remain disclosed.

Rollback boundary: authored public gallery/lightbox, CTA tracking helper/wiring, related types and tests only; preserve the existing business page and WhatsApp navigation.

T2 evidence: `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/product-gallery.test.ts` passed 6/6, exit 0; `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` passed with no diagnostics, exit 0; `git diff --check` passed, exit 0 (LF/CRLF advisories only). Ordinary checks, no RED claim. The tsconfig flag matches installed JSX/static-rendering patterns; explicit React imports avoid classic JSX runtime failures.

T2 files: shared-derived public gallery type in `apps/web/src/types/business.ts`; bodyless `trackWhatsappClick` in `lib/api.ts`; one click handler in `WhatsAppButton.tsx`; all three server profile CTA instances pass business.id; the server page adds keyed `ProductGallery.tsx`. `product-gallery.ts` owns ordering, description, bounded navigation, and reduced-motion values; adjacent `product-gallery.test.ts` covers helper execution and static/wiring evidence. No full-page client conversion or dependency/configuration change.

T2 accessibility decision: native `dialog.showModal()` supplies top-layer modality, focus containment and Escape behavior; explicit close control and connected-trigger focus restoration are wired. Gallery entry/selection animates inside the dialog, with zero duration/scale changes under `useReducedMotion`; close is immediate, not delayed for animation. Empty gallery renders nothing; per-image failures render descriptive placeholders. Context7 verified Motion accessibility APIs; MDN verified native dialog behavior. Six tests prove request dispatch before delivery, synchronous/rejected failure containment, preserved anchor destination/wiring, ordering/boundaries, empty/static markup and reduced-motion values—not mounted focus, keyboard, image-error or browser navigation proof. Those checks remain pending.

## T3 — Dashboard metrics and five-image manager

State: implemented; T3 local checks passed. Dependency: T1 contracts. Mounted auth-switch/file-picker/browser behavior remains unverified.

- [x] Add authenticated/no-store analytics reads and dashboard metrics for views, total raw WhatsApp clicks, and honestly labeled ratio with a zero-denominator state.
- [x] Add the five-image upload/delete manager with captions, deterministic ordering, visible remaining capacity, supported-file guidance, busy/disabled states, retries, and clear errors. Do not add an unrequested reorder/caption-edit API.
- [x] Guard authenticated data loading and prevent stale session/results or overlapping mutations from replacing current state. Refresh or reconcile server-authoritative gallery and counts after mutations; the browser limit is UX, not DB enforcement.
- [x] Add adjacent functional tests for metric/ratio calculation, auth/no-store requests, unauthorized/error/empty states, capacity, duplicate mutations, recovery, and stale response protection.

Done when: the owner sees only their analytics and can safely manage zero through five images; server overflow and cleanup failures are not disguised as success.

Rollback boundary: authored dashboard metric/manager components, helpers/types, and tests only; retain existing dashboard editing/authentication and T1 backend behavior.

T3 evidence: final `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/product-gallery.test.ts ../web/src/components/owner-gallery.test.ts ../web/src/components/logout-navigation.test.ts` passed 26/26, exit 0 (6 T2, 13 T3, 7 prior logout/guard regressions). `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` passed with no diagnostics, exit 0; `git diff --check` passed, exit 0, LF/CRLF advisories only. Earlier combined T2/T3 run passed 18/18 before adding the empty/denied ownership metadata-clearing test. No T2/T3 failing run or RED cycle is claimed. No source edits occurred after final checks; tracking evidence was added afterward, with whitespace rechecked.

T3 files: `lib/api.ts` adds validated shared-derived analytics and gallery requests, localized operational errors, optional abort signals, and strict owner-profile reads (failures are no longer disguised as an absent business). All private reads/mutations use bearer auth and no-store; FormData generates its own multipart boundary. `components/owner-gallery.ts` owns calculation, client guidance and the subscribable session; `BusinessInsights.tsx` renders Spanish metrics/manager and retry states; `owner-gallery.test.ts` tests actual session/API helpers plus feasible static/wiring markup. Dashboard integration preserves sector/contact cards, editing and intentional logout guard behavior. The existing views value remains visible until authoritative analytics replaces it; unavailable clicks/ratio use a dash, not fabricated zeros. Zero views explicitly cannot produce a ratio; values above 100% are not clamped or called verified sales conversion.

T3 lifecycle/recovery decision: the dashboard remounts on user/token/auth-loading ownership changes, and insights remount on business/token changes, so prior private state is not rendered while effects catch up. Business reads and insights use aborts plus generation/epoch checks, including Strict Mode-style cleanup/re-setup. Cached immutable snapshots and stable subscriptions follow Context7 React guidance. Every write takes a synchronous shared lock, blocks overlapping refreshes/mutations, reconciles a confirmed image locally and refreshes authoritative metrics/gallery. Read failure is distinct from mutation outcome and blocks further writes until a successful refresh. Empty/denied/changed ownership clears analytics and retained deletion metadata.

T3 deletion retries retain failed image IDs/captions in memory even after a refreshed read hides tombstones. A first DELETE 404 remains an error; only a retained retry may treat 404 as completed, after a fresh authenticated `/me` confirms the same current business. Genuine ownership/session errors are not swallowed. Reload/unmount drops in-memory retry metadata, so T1 operator recovery may still be required. Upload failure refreshes before another attempt; the UI never blindly retries an ambiguous upload. Capacity is advisory (0–5 active images), with a visible pending-cleanup warning; the DB invariant remains authoritative.

T3 tests cover metrics/zero denominators, MIME/size/caption/capacity guidance, bearer/no-store/FormData/error contracts, empty/error/stale data, cancelled late reads, duplicate-write locking, successful mutation plus failed refresh, overflow/ambiguous failure, tombstone retries, ownership-confirmed 404, disposal/re-setup and initial disabled markup. These are controlled helper/static tests, not mounted React, browser focus/file upload or live DB/Storage proof. Browser checks listed below remain pending. No new dependencies, configuration, backend changes, migrations, remotes, commits, services, SDD or native review were performed in T2/T3.

T2/T3 size: 890 authored added/deleted web source/test lines against the initial checkout, excluding tracking documentation: tracked web changes 165; new public gallery/helper/tests 204; new owner insights/session/tests 521. T3's new files alone exceed the advisory 400-line guideline; lifecycle, recovery and tests were kept coherent rather than minified or omitted. This is cumulative T2/T3 evidence, not an invented per-task commit diff. T1's separate 865-line receipt remains unchanged. Skill resolution remains `paths-injected` using the exact two skill paths above. Full document/mirror #60 updated and read back after each task.

## T4 — Local verification and migration instructions

State: completed for authorized local verification/documentation on 2026-11-09. Dependencies: T1–T3. This task consolidates evidence; it does not postpone behavior tests to the end. External acceptance checks remain pending below.

- [x] Record exact focused test targets, commands, pass/fail counts, exit codes, and failures/fixes. No claimed RED unless it was actually executed; no configured TDD mode was found during exploration.
- [x] Run only authorized local checks using installed tools. Build shared first if shared types changed, then focused tests and all three nonincremental type checks. Record blockers honestly; do not install tools or use live services to bypass them.
- [x] Review scope/privacy/error paths and authored line counts. Record runtime scenarios and exact results, or an explicit pending/blocked reason; mock tests are not DB/browser proof.
- [x] Document migration filenames, prerequisites/order, concurrency invariant, policies, storage setup/cleanup, compatibility, backup/rollback/data-loss implications, and post-authorization smoke checks. Migration execution remains blocked pending explicit destination/session authorization.
- [x] Update this complete document and full Engram mirror with evidence and remaining gaps; read both back. Do not mark browser/DB checks passed without execution.

### T4 fresh local evidence

Foreground checks from repository root, shared build first, against current source bytes (not inferred from earlier receipts):

| Exact command | Observed result |
| --- | --- |
| `pnpm.cmd --filter @plataforma/shared build` | `tsc -p tsconfig.json`, exit 0. Shared only; no API/web production build. |
| `pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts` | 24 passed, 0 failed/cancelled/skipped/todo, exit 0 (20 engagement, 4 moderation). |
| `pnpm.cmd --filter @plataforma/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/src/components/product-gallery.test.ts ../web/src/components/owner-gallery.test.ts ../web/src/components/NewBusinessForm.category.test.ts ../web/src/components/logout-navigation.test.ts ../web/src/components/AuthLoading.test.ts ../web/src/components/AuthControlsTransition.test.ts ../web/src/components/admin/moderation.test.ts ../web/src/context/auth-operations.test.ts` | 71 passed, 0 failed/cancelled/skipped/todo, exit 0 across eight discovered local test files (6 public gallery, 13 owner gallery, 52 regressions). This replaces, rather than assumes, the prior 60-test receipt. |
| `pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false` | No diagnostics, exit 0. |
| `pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false` | No diagnostics, exit 0. |
| `pnpm.cmd --filter @plataforma/web exec tsc --noEmit --incremental false` | No diagnostics, exit 0. |
| `git diff --check` | Exit 0; LF/CRLF advisory warnings only. Rechecked after tracking update. |
| `git diff --no-index --check -- NUL <file>` for every file returned by `git ls-files --others --exclude-standard` | All 12 authored untracked candidates checked, including SQL, deployment guide, source/tests and tracking. Exit 1 denotes file differences; no whitespace-error diagnostics. LF/CRLF advisories only. Tracking rechecked after its final edit. |

No failures or source fixes were needed in this T4 run. These are ordinary functional checks, not a RED cycle. API cleanup/ambiguous-outcome messages are expected failure-injection logs, not live failures. API tests execute isolated loopback Express routes with mocked Auth/DB/Storage; web tests execute helpers and static markup/source wiring. The live endpoint harness was excluded. No credentials, live services, migration execution, installs, dependency/configuration changes, API/web production builds, commits, remotes, SDD, native review, or delegation were used.

### Scope, privacy, recovery and size receipt

Targeted source inspection confirmed route precedence, ownership-before-buffering, session-derived analytics, safe gallery projections, bodyless nonblocking keepalive delivery, one tracking handler per CTA, all three profile CTA IDs, native-dialog wiring, auth-keyed remount/cancellation, and explicit mutation/read errors. No concrete source defect was identified within this bounded check; this is not a full security or mounted-runtime review. API approved-only reads/clicks recheck status in SQL; five non-null unique constrained slots bound all writes, including tombstones. Declared RLS/grants and empty-search-path service-only functions match the guide; effective deployed policies/locking were not executed.

Storage deletion is tombstone → object → metadata. It has no automatic retry loop or sweeper: each user retry sends the same scoped DELETE; hidden tombstones keep capacity occupied. Only retained retries can accept 404 after fresh ownership confirmation. Reload/unmount loses retry IDs; process crashes, business cascades and ambiguous transport outcomes can require separately authorized operator reconciliation. Public bucket URLs are not confidential even after API status changes.

Reviewed existing deployment guide `apps/api/sql/0002_whatsapp_gallery.md` against the prepared SQL and implementation; no adjustment was needed. It requires 0001/schema/bucket/role prerequisites, backup and explicit destination/session authorization, then 0002 and confirmed schema discovery **before API/frontend deployment**, plus effective-grant/concurrency/Storage/browser smoke checks. It covers non-idempotence, compatibility, public-asset limitations, orphan/tombstone recovery and destructive rollback/data loss. All operational smoke boxes remain unchecked.

Size remeasured using `git diff --numstat` and `git diff --no-index --numstat -- NUL <file>`: tracked source changes 218 additions + 53 deletions = 271; untracked source/migration/tests 1,484 additions; cumulative T1–T3 source/migration/tests total 1,755 authored lines (T1 865; T2/T3 890). Existing deployment guide adds 67 documentation lines; this task document is additional tracking, not source. T4 edits only this tracking document; no artificial splitting, minification or test removal. The 400-line advice remains exceeded honestly, with no fabricated per-task commit diff.

Skill resolution: `paths-injected`; re-read the exact two skill files named in T1 before T4. CodeGraph confirmed the absent index; targeted reads/diffs used without initialization or configuration changes. Preserve all pre-existing dirty/untracked feature files and unrelated work.

Pending browser checks: actual WhatsApp opening while tracking is delayed/failing; keepalive behavior during page exit; mobile gallery layout; keyboard-only lightbox open/navigation/close; focus trap/return; screen-reader names and announcements; reduced motion; broken images; owner upload/delete failures and capacity; auth changes during requests. No browser runner is installed or executed by this task.

Pending DB checks: migration application, real concurrent sixth-image rejection, transaction/status-race enforcement, grants/policies, aggregation, and storage cleanup/retry behavior against an explicitly authorized destination/session. No database migration or live-service request was executed.

Done when: every required local check has a recorded outcome and instructions clearly separate prepared migrations from executed migrations. Any required failure or blocked verification remains visible; browser/DB execution gaps are not silently marked complete.

Rollback boundary: authored verification/instruction additions only; use T1–T3 boundaries for behavior rollback and never reset unrelated files.

## Next step

T4 local verification/documentation is complete; T1–T3 remain ready for the parent's candidate-boundary review. The full task document is mirrored under the locator above and both copies are read back during finalization. No native review was run by this writer. Obtain separate destination/operation/session authorization before SQL/Storage integration or deployment; obtain browser evidence for the pending interactions. The remaining acceptance boxes stay unchecked because local mocks/static checks are not end-to-end proof.
