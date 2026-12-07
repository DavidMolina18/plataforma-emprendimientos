# Deploy WhatsApp analytics and the product gallery

Apply `0002_whatsapp_gallery.sql` **before deploying the new API or frontend**. The public detail endpoint now requires its gallery RPC: missing migration/schema-cache entries are explicit errors, not a fallback empty gallery. This guide is prepared operational guidance; no migration, live Storage request, or deployment was executed during local implementation. Local checks do not certify production readiness; parent review and integration checks remain pending.

## Prerequisites and authorization

1. Obtain explicit approval for the destination, migration/Storage operations, and credential/session. Do not discover or reuse ambient authenticated sessions. Use the deployment's existing secret-management mechanism; never expose the service-role credential to the browser.
2. Back up the destination and record the currently deployed API/web versions. Verify existing `public.businesses` and its UUID keys/status/owner columns, Supabase roles (`anon`, `authenticated`, `service_role`), UUID generation, and the existing application schema. Apply/verify `0001_atomic_increment_views.sql` first. This feature does not alter that existing view function or its privileges.
3. Inspect `business-assets` Storage configuration. The EOF appendix in 0002 creates a missing **public** bucket, accepts an existing matching public bucket, and fails explicitly for an existing private bucket or mismatched name; it never changes existing visibility. The API also checks public readiness for gallery/logo/cover operations and can create a missing public bucket. Its server-only service client must be able to upload/remove objects and derive public URLs. Check effective existing Storage policies do not let browser roles write/delete gallery objects or alter another owner's files; 0002 does not alter those policies.
4. Treat images as public assets, never confidential content. APPROVED-only API projections do not revoke previously known public object URLs. Prepare retention/volume monitoring for raw click events and a separately authorized orphan/tombstone recovery procedure.

### Diagnose disabled owner uploads

The gallery first loads `/api/v1/businesses/me`, then `/api/v1/businesses/me/analytics`.
A failed authoritative read intentionally disables file/caption/upload controls until a successful refresh;
do not bypass this capacity/ownership gate. Required ownership/gallery failures remain errors;
optional historical views/click failures omit only the unavailable metric and preserve the real gallery.
Analytics server logs use `[GET /me/analytics] Error:`; `/me` retains `[business-owner-read] failed`,
with static route/stage and sanitized `code`, `message`, `details`, `hint`. Unknown text is redacted;
do not add raw errors, stacks, requests, credentials, row data or filenames to these diagnostics.
Local schema/type agreement does not establish the deployed failure cause.

Gallery writes require **public `business-assets`** readiness. The API checks the bucket and can
create it public when absent; existing private buckets fail without conversion.
In the separately authorized Supabase project, inspect Storage -> `business-assets` and its public
reading configuration. Verify service-side upload/remove and public reading of a non-sensitive test
asset under `gallery/<business UUID>/<image UUID>.<jpg|png|webp>`. Do not add broad public write/delete
policies. The migration's EOF appendix provisions only a missing public bucket. Neither loading GET accesses
Storage, so a missing/private bucket cannot by itself explain a failed gallery loading GET.
No bucket, policy or deployment state was changed by the local diagnostic correction.

## Deployment order

1. Through the explicitly authorized migration mechanism, apply `0002_whatsapp_gallery.sql` after the prerequisites above. Its original tables/functions/grants use one transaction; the EOF Storage appendix uses a second transaction after the original commit. If the appendix fails, metadata may already be committed: inspect state rather than replaying the whole file. The appendix accepts an already matching public bucket, but the complete migration is not idempotent. This repository has no migration runner.
2. Verify the new tables, constraints, RLS, effective grants and function owners using that authorized session. The trusted migration role must own/execute the SECURITY DEFINER functions as intended. Request/confirm a PostgREST **schema-cache reload** through the platform's approved mechanism, and confirm all three RPC signatures are discoverable. Do not mistake a configuration-only reload for confirmed schema discovery.
3. Deploy the matching API, then the frontend/shared build. Confirm browser API routing/CORS through the real deployment path. No new environment variable or dependency is required. The existing service-role DB client stays server-side; bearer sessions supply owner identity.
4. Run the authorized smoke checks below. Record destination, release/migration identity, session used, exact scenarios/results, and unresolved failures without logging secrets. Do not enable the feature as production-certified based only on mocked tests.

## Persistence and API boundaries

| Boundary | Intended behavior to verify |
| --- | --- |
| Clicks | `whatsapp_clicks` stores only server-generated event ID/time and business FK; indexed business-scoped exact totals. Raw clicks are not unique people, conversations or sales. `record_whatsapp_click(uuid)` locks an APPROVED business against status changes until the insert transaction finishes. |
| Gallery capacity | `display_order` is NOT NULL and constrained to 0–4; `UNIQUE (business_id, display_order)` bounds all insertion/update paths to five rows. `add_business_gallery(uuid,uuid,uuid,text,text,text)` serializes allocation with a business lock, rechecks session-derived ownership, and chooses the first free slot. Tombstones retain slots until cleanup completes. |
| Private access | RLS is enabled with no direct client policies. PUBLIC/anon/authenticated table privileges and new-function execution are revoked. Service_role can SELECT events and SELECT/UPDATE/DELETE gallery; new inserts go through the functions. All three new functions have empty search_path and schema-qualified tables, with service_role-only execution. Verify effective grants, not just declared intent. |
| Public projection | `public_business_gallery(uuid)` rechecks/locks APPROVED status, excludes tombstones, and returns only `{ id, image_url, caption, display_order }` ordered by slot then ID. Storage deletion metadata and owner click totals are not public API fields. |
| Owner API | Authenticated `GET /api/v1/businesses/me/analytics` resolves the newest owned business like `/me`, requires an authoritative gallery, independently omits unavailable historical views/click counts, returns null when no owned business exists, and uses private/no-store. Gallery POST/DELETE require actual ownership, not an ADMIN override. Authentication and business ownership precede multipart buffering. |
| Storage path | Generated only by the API: `gallery/<business UUID>/<image UUID>.<jpg|png|webp>`, with no upsert. SQL binds the path to both IDs. Deletion checks a strict scoped stored path, never a URL or client-selected path. |

Owner uploads use `POST /api/v1/businesses/:id/gallery`: multipart one `image`, optional trimmed `caption` of at most 200 characters, JPEG/PNG/WebP with matching signature/MIME, at most 5 MiB. Unknown fields, multiple files and client ordering/path input are rejected. Success is 201, capacity conflict 409, oversized file 413. DELETE `/:id/gallery/:imageId` succeeds with 200; absent/scoped-out resources return 404. No reorder/caption-edit API exists.

### Storage read/write authorization

Public asset URLs use the bucket's public flag; no extra browser SELECT/list policy is needed.
Writes use the backend service role, which bypasses RLS, after API authentication/ownership checks;
redundant service-role policies would not add ownership enforcement. No browser write/delete policies
or modifications to existing Storage policies are included. Existing policies still require a separate
authorized effective-access review. A known public URL is not restricted by metadata approval status.

Official Supabase references, consulted through Context7:
[SQL bucket creation](https://supabase.com/docs/guides/storage/buckets/creating-buckets),
[access control](https://supabase.com/docs/guides/storage/security/access-control), and
[service-key RLS bypass](https://supabase.com/docs/guides/storage/uploads/faq).

Public click POST `/:id/click-whatsapp` accepts no body or an empty JSON object and returns 202 for approved businesses, 404 for non-approved/unknown, 400 for invalid input. The browser sends a nonblocking bodyless keepalive request with credentials omitted; tracking errors must never block the original WhatsApp anchor navigation.

The public burst guard is process-local: 30 requests per socket address/minute, 600 total/minute, expiring bounded entries, 429 with Retry-After. It does not trust forwarded headers, persist visitor identity, deduplicate events, or provide a distributed quota. Verify reverse-proxy topology: shared socket addresses can collapse visitors into one quota. Deployment-level edge protection remains an operational responsibility.

## Failure cleanup and recovery

Storage and PostgreSQL are not one transaction:

- **Insert rejected after upload:** definite SQL/PostgREST rejections, including a concurrent sixth image, trigger object compensation. Failed compensation returns failure and logs only business/image IDs for recovery. A process crash can still leave an orphan; there is no background sweeper.
- **Ambiguous upload/insert outcome:** transport failures may have committed. Do not delete an object merely because the client saw an error. Refresh owner data, inspect the logged IDs under separate authorization, confirm the transaction has finished and whether an active row references the object, then reconcile. Never blindly retry an ambiguous upload or delete an active referenced object.
- **Delete:** persist `deleted_at` first, remove the object second, delete metadata last. Failed tombstone persistence must leave the object untouched. Later failures leave hidden, retryable tombstones; never restore them as active after object removal. A successful empty object removal is already-absent success; bucket/auth/other errors remain failures.
- **Retry:** retry the same scoped DELETE with the owner session. The manager retains failed IDs even if refreshed reads hide tombstones. A retained retry's 404 is treated as completed only after `/me` still confirms the same business; other ownership/session errors remain errors. Reload/unmount loses in-memory retry IDs, so operators may need to reconcile stored tombstones. Their slots remain occupied until row cleanup finishes.
- **Operator reconciliation:** use trusted row metadata and logged business/image IDs. Remove only canonical scoped objects after confirming they are orphaned or tombstoned. Check active references before orphan cleanup. Business deletion cascades feature rows but does not delete Storage objects; account for those orphans too. Object URL/CDN caching can outlive metadata deletion; verify real serving behavior separately.

## Authorized post-deployment smoke checklist

All boxes are **pending** until executed against the explicitly authorized destination/session:

- [ ] Verify anon/authenticated cannot directly read/mutate feature tables or execute the three new RPCs; verify intended service-role access and actual API ownership checks.
- [ ] APPROVED click creates one server-timestamped raw event; unknown/PENDING/REJECTED clicks create none. Race a status change with click insertion and public gallery reads; verify transaction/status enforcement.
- [ ] Owner A cannot mutate Owner B's gallery, even with ADMIN role or a mixed business/image ID. Unauthenticated/stale sessions fail; analytics/private errors are no-store.
- [ ] Upload five valid images, then issue concurrent extra uploads through separate requests. Verify at most five DB rows/slots, clear overflow and successful compensation without orphan growth. Also test wrong MIME/signature, excess size/count and unexpected multipart fields before Storage writes.
- [ ] Inject/observe insert failure, compensation failure, tombstone-write failure, object-remove failure, final metadata-delete failure and already-missing objects. Confirm no intentionally active row points to an object removed before a failed DB write, and retry/reconciliation completes safely.
- [ ] Verify exact event totals, existing views, empty analytics/gallery and deterministic ordering. Zero views show an unavailable ratio; ratios above 100% remain raw, unclamped indicators. No storage paths/private totals appear in public responses.
- [ ] In a real browser, test all three WhatsApp CTAs with slow/rejected tracking and page exit; verify immediate navigation and no accidental double submission. Check mobile gallery, broken images, native dialog keyboard/Escape/focus return, screen-reader names/announcements and reduced motion.
- [ ] Test owner picker/caption/capacity/disabled states, duplicate submit/delete, stale requests, auth switches/unmount, failed refresh after confirmed mutation, and deletion retries after tombstone omission. Check reload recovery and operational log visibility.

## Rollback and data-loss boundaries

Stop feature writes and deploy matching previous API/frontend versions **before removing the required RPCs**. Leaving the new API deployed while dropping 0002 breaks public detail/analytics. Prefer leaving additive tables/functions in place while diagnosing an application rollback.

For an explicitly authorized destructive rollback, back up raw events and gallery metadata/captions first, then clean gallery objects through authorized Storage operations while trusted paths are still available. Follow the commented drop order in `0002_whatsapp_gallery.sql`: public gallery RPC, gallery insert RPC, click RPC, then the two feature tables. Dropping tables irreversibly loses collected events/captions unless restored from backup and does not delete Storage objects. Do not drop existing businesses, the view-counter function, other images, or the bucket. Preserve unrelated application changes.

## Local evidence locator

`odd/tasks/whatsapp-analytics-product-gallery.md` records exact local commands, test counts, scope/size receipts and unresolved integration gaps; Engram project `plataforma-emprendimientos`, topic `odd/whatsapp-analytics-product-gallery/tasks`, observation #60 contains the full mirror. Helper/loopback mocks and static markup are not SQL, Storage, mounted-browser or deployment proof. Parent review remains a separate pending gate.
