# Business opening hours: API-only delivery

Status: OH-API-01..04 implemented and locally verified. Parent fully read the original 121-line tracker and full mirror #259, then explicitly authorized sequential single-writer implementation. No deployment claim is made.
Local tracker: `odd/tasks/business-opening-hours-api.md`. Full Engram mirror: project `plataforma-emprendimientos`, topic `odd/business-opening-hours-api/tasks`, observation #259.

## Objective and boundaries

Expose validated owner-editable opening hours through `apps/api` only. The user reports `businesses.opening_hours` JSONB and both spatial RPC fields deployed with Bogota evaluation; database/RPC state was not independently verified.

Authorized: scoped API implementation/tests, this tracker/full mirror and ephemeral mocked loopback harness. No shared/frontend/SQL edits, live DB/services, env or credential inspection, remote work, installs, migrations, commits, dev servers or native review lifecycle. Existing dirty telemetry/gallery/auth/SQL/frontend changes were preserved.
Artifacts use technical English. TDD is off; ordinary regression checks are required, not a RED-first cycle. The 400-line task review budget is advisory, not a reason to compress code or omit tests.

## Delivered contract

- Reusable nullable `openingHoursSchema`: optional mon/tue/wed/thu/fri/sat/sun, each an array of 0-2 `{ open, close }` slots. Both strings match `/^([01]\d|2[0-3]):([0-5]\d)$/`; equal times fail.
- Overnight, overlapping and unsorted slots remain valid. No chronological ordering, sorting, merging or overlap rejection was added.
- `null` explicitly clears hours; `{}` remains an empty schedule; absent PATCH hours do not update the column; empty day arrays remain valid. PUT requires the hours property, including valid explicit null.
- Authenticated `PUT /api/v1/businesses/:id/hours` validates UUID/body after authentication. The actual admin-client UPDATE filters both id and authenticated owner_id; ADMIN has no override. Unknown/non-owned IDs share 404.
- PUT writes only opening_hours and updated_at, preserving all spatial/business fields. HTTP 200 returns `{ success: true, data: { opening_hours: persistedValue } }`.
- Both general PATCH paths accept supplied object/null/{} and preserve omitted hours. All preexisting geometry/delivery-zone replacement defaults remain unchanged. General PATCH remains JSON-only; stringified JSON hours fail.
- Approved public detail explicitly selects hours. Catalog/me/moderation wildcard projections retain hours unchanged. Existing category/gallery/drop/view behavior, approval gates, authorization and owner resolution remain intact.
- Map/nearby already return raw RPC rows; no normalizer was introduced. Hours and true/false/null is_open_now pass through exactly, with no application-time calculation, Boolean coercion, reordering or filtering. Nearby raw null and map null-to-empty-array semantics are unchanged.
- Existing object-schema unknown-key stripping is preserved, not replaced with stricter rejection. Protected mutation fields are never spread into updates.

## Evidence map and implementation scope

| Boundary | Evidence and implementation |
|---|---|
| Reusable schema/types | New `business.hours.ts` is pure validation/type code. API-local HoursDatabase overlays businesses Row/Insert/Update while preserving other tables/functions/public metadata and business Relationships. No any or shared regeneration. |
| Persistence | New `business.hours.persistence.ts` contains narrowly typed hoursDb accessor and exact-owner PUT handler. Runtime persistence is separate from validation to avoid eager environment/client imports. |
| Shared validation integration | `business.validation.ts` extends imported shared updateBusinessSchema locally; inferred update input retains existing defaults. Both PATCH routes now use this extension. |
| Routing/security | `business.routes.ts` wires requireAuth before ID/body validation and the owner-constrained PUT. Existing moderation status authorization is unchanged. |
| PATCH payload | `business.controller.ts` conditionally includes hours only when not undefined and uses the local typed accessor for PATCH. It still allowlists other editable fields. |
| Reads | Detail uses the local accessor and adds hours to its explicit select. Wildcard catalog/me/admin paths and generic enrichActiveDrops remain unchanged. |
| Spatial | Existing getNearby/getMap raw passthrough needs no source edit; tests assert all nine hours/open-state combinations plus legacy null/opaque-row behavior. |
| Admin boundary | `modules/admin/*` is ping-only; actual moderation is in the business controller/routes. No separate API admin DTO needed changes. Existing status update retains but does not edit hours. |
| JSON/multipart | index.ts installs express.json; PATCH has no multipart parser. Upload/gallery Multer paths were untouched. |
| Regression compatibility | `business.engagement.test.ts` received only a null-hours fixture/assertion and exact expected detail projection update. Existing dirty gallery/diagnostic tests remain intact. |

CodeGraph was used before source exploration and edits; targeted raw reads covered omitted source ranges and config/package metadata. Installed Zod 4.6.7 was verified and Context7 Zod4 docs checked for schema integration. No new dependency/configuration was added.

## Completed work units

### OH-API-01 — Local reusable validation and typing

Objective/scope: pure schema, local Database overlay, local PATCH extension and six schema tests; authorized by parent implementation gate.
- [x] Validate exact time/slot/day shapes, all seven optional days and max two slots; reject equal times, malformed values, missing slot fields and invalid roots.
- [x] Accept overnight/overlap/unsorted slots; preserve null/{}/absent and existing defaults; strip unknown keys; reject serialized object strings.
- [x] Keep shared source unchanged and preserve Database relationships with a narrow local client cast.
Evidence: focused suite 6/6 and API typecheck exit 0 at unit completion. Schema-only runtime boundary: N/A.
Rollback: remove local schema/type extension and dedicated assertions only; persistence/routes must be removed together if already applied.

### OH-API-02 — Exact-owner PUT and optional PATCH persistence

Objective/scope: persistence module, controller/routes and six additional mocked HTTP tests; authorized after OH-API-01.
- [x] Owner PUT object/null/{} success returns persisted hours; actual UPDATE includes id+owner predicates, no ADMIN exception.
- [x] ADMIN owner succeeds; ADMIN/non-owner/unknown denial, missing/invalid auth, invalid UUID/body, returned/rejected DB failures and no unintended mutation are checked.
- [x] PUT preserves spatial/protected fields; both PATCH paths persist supplied hours and leave omitted hours absent from payload without changing other existing defaults.
- [x] Mock config/env and Supabase before runtime imports; bind port 0 only on 127.0.0.1.
Evidence: focused 12/12, four existing suites 67/67, API typecheck exit 0.
Correction receipt: initial regression 60/67 exposed eager Supabase import through schema before existing spatial fixtures installed their mock. Separating pure schema/types from persistence fixed it; rerun 67/67. No real client/service or env load occurred in implementation checks.
Rollback: remove PUT route/persistence and conditional PATCH additions/tests, without reverting dirty controller/routes wholesale.

### OH-API-03 — Read and spatial contract propagation

Objective/scope: detail projection and five additional read/spatial tests, plus engagement projection assertion; authorized after OH-API-02.
- [x] Catalog/profile/me retain object/null/{}; approval and owner selection, categories, gallery, drops and views remain covered.
- [x] Admin listing/status responses retain hours and status mutation cannot edit them.
- [x] Both RPC routes retain hours plus true/false/null state, duplicates/order/opaque fields and existing null semantics with no table enrichment.
Evidence: focused 17/17, final regressions 67/67 and API typecheck exit 0.
Correction receipt: first final regression was 66/67 because existing engagement test asserted the previous exact detail projection. Updated only that expectation and a null-hours fixture/assertion; rerun passed.
Rollback: remove detail accessor/projection change and dedicated read assertions; keep existing raw spatial code and dirty diagnostics intact.

### OH-API-04 — Isolated verification and handoff

Objective/scope: exact local checks, scope inspection and full tracker/mirror reconciliation; authorized verification only.
- [x] Final focused 17/17, existing regression 67/67; both exit 0, zero failures/skips.
- [x] API typecheck and git diff --check exit 0. Diff check emits only preexisting CRLF warnings.
- [x] Source changes limited to seven API files listed below; no unrelated files reverted or shared/frontend/SQL outputs generated.
- [x] Full tracker/mirror updated and read back. Production/browser/deployment behavior remains unverified.
Runtime harness: injected DB/auth/env, ephemeral loopback only, no app entrypoint/dev server.
Rollback: remove this feature's additions only using the per-unit boundaries; no commits were created.

## Exact verification commands

Run from repository root. TDD source: user/session instruction; root/API/shared manifests and API/base tsconfigs contain no enablement, openspec/config.yaml absent; existing business-telemetry-api tracker records off. Runner: installed API tsx and node:test.

```powershell
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.hours.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test --require C:/Users/Usuario/AppData/Local/Temp/opencode/business-hours-test-env.cjs src/modules/business/business.spatial.test.ts src/modules/business/business.nearby.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts
pnpm.cmd --filter @plataforma/api typecheck
git diff --check
```

Final results in order: 17/17 exit 0; 67/67 exit 0; typecheck exit 0; diff check exit 0. Negative-path gallery/detail diagnostic logs are fixture output, not failures. No dotenv injection notice occurred in implementation checks.

The ephemeral preloader is outside the repo and resolves config/env.ts from the API package cwd, installing this cache entry before imports:

```javascript
const environment = require.resolve(process.cwd() + '/src/config/env.ts');
require.cache[environment] = {
  id: environment,
  filename: environment,
  loaded: true,
  exports: { env: { NODE_ENV: 'test' }, isDevelopment: false },
};
```

The new hours suite installs its own equivalent env stub plus mocked Supabase before runtime imports, so the focused command needs no preloader. Recreate the ephemeral file with the shown content if absent; never rerun old suites without env isolation.
Historical preparation caveat: original 67/67 baseline automatically loaded dotenv via owner-read imports and printed an injection count; no values were inspected or reported. All authorized implementation checks prevented that inherited side effect.

## Changed files, size and limitations

- New: `apps/api/src/modules/business/business.hours.ts` (38 lines), `business.hours.persistence.ts` (25), `business.hours.test.ts` (365).
- Modified in the same API directory: `business.validation.ts`, `business.controller.ts`, `business.routes.ts`, `business.engagement.test.ts`.
- Tracker/full mirror updated; external ephemeral preloader is eight lines. No production configuration changed.
- Feature-only authored source/tests total 468 added-plus-deleted lines across these seven files (457 additions, 11 deletions); preexisting dirty diff and tracker/preloader are excluded. Tests remain with their behaviors; work units are independent review slices, not commits.
- Shared package uses dist exports; no shared rebuild or source/output edits were needed.
- Live DB/RPC schema/grants/cache/production rows and Bogota calculation are user-reported and unverified. No deployment, mounted browser, frontend compatibility or broad full-repository test claim is made.
- No implementation blocker remains. Parent may inspect the updated tracker/full mirror and deliver the scoped result.
