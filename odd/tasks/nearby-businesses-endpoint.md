# Nearby businesses endpoint

Status: T1 and T2 locally verified. No unresolved required failures; no deployment or review certification.
Local locator: `odd/tasks/nearby-businesses-endpoint.md`.
Full mirror: project `plataforma-emprendimientos`, topic `odd/nearby-businesses-endpoint/tasks`, observation #101.

## Objective and authorization

Expose public GET `/api/v1/businesses/nearby` through the typed API so callers need not access the spatial database directly. Existing `/map` handles bounds, not proximity. Delegate distance computation and ascending order to the deployed RPC; do not implement spatial logic locally.

Authorized source scope: API business validation/controller/routes, new `business.nearby.test.ts`, and only the necessary shared `Database.public.Functions` signature in `packages/shared/src/types/supabase.ts`, plus this document/full mirror. Preserve existing contracts. No frontend, SQL/migrations, deployed RPC changes, dependencies/configuration, installs, secrets/environment inspection, services/remotes, commits, SDD, or native reviews. Parent handles RDD. About 400 authored lines is advisory; never compress code or omit tests to fit.

## Exact contract and normalization correction

```typescript
z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().positive().optional(),
  categoryId: z.string().uuid().optional(),
  search: z.string().optional(),
});
```

Public `/nearby` must precede `/:slug`, use existing query validation and `getSupabaseDbAdmin()`, and call exactly `get_nearby_businesses` with `{ user_lat: lat, user_lng: lng, radius_meters: radiusKm ? radiusKm * 1000 : null, p_category_id: categoryId || null, p_search: search || null }`. This corrects the earlier plan's nullish operators BEFORE implementation. Empty search maps to null; whitespace remains unchanged. Empty category fails UUID validation, not normalization. Return 200 `{ success: true, data }` unchanged, including null and original ordering/unknown fields. No sorting/projection or fallback table scan. Propagate RPC and transport errors through existing error handling. Only `distance_meters: number` is known in Returns; use `{ distance_meters: number }[]`, not fabricated Business columns, `any`, or broad RPC casts.

Number coercion is intentional: blank/whitespace coordinates become zero; hexadecimal/scientific strings and coercible arrays can pass; missing/nonfinite/out-of-range coordinates fail. Omitted radius becomes null; zero/negative/blank/nonfinite radius fails. Test actual Express parsing and direct schema behavior, without borrowing strict map validation. Search is never trimmed. Large finite radius multiplication can overflow; report this explicit schema edge, do not silently add limits.

## Baseline and method

- Baseline: no tracked changes; only this preparation document is untracked. Shared parent exists. CodeGraph consulted before structural exploration; directed reads filled omitted source sections.
- TDD off for ordinary functional work, no RED claim. Existing workflow source: `odd/tasks/whatsapp-analytics-product-gallery.md:23`, reiterated in `business-postgis-map.md:25`; current package manifests have no test/TDD script. Runner: existing API `tsx --test` with `node:test`.
- Existing offline harness replaces Supabase exports in `require.cache` before route import and uses controlled Express loopback HTTP. Never instantiate real clients or run `src/scripts/test-endpoints.ts`.
- Shared runtime/types resolve from `dist`; shared build precedes consumers. Existing strictly typed admin client requires the missing nearby Functions signature.
- Prior official Context7 Zod/Supabase evidence covers Number coercion, finite/positive validation and Functions Args/Returns. It does not certify the deployed RPC.
- `skill_resolution: paths-injected`; full skills read first: `C:/Users/Usuario/.config/opencode/skills/work-unit-commits/SKILL.md` and `C:/Users/Usuario/.config/opencode/skills/cognitive-doc-design/SKILL.md`. Registry is cached selection context only; no general-agent model override changed.

## T1 — Endpoint validation, routing, typing, and matching tests

State: locally verified.
- [x] Implement exact schema/inferred output type, getNearby handler, public route before slug, and minimal shared Functions signature with exact five Args (nullable radius/category/search).
- [x] Add production route/schema tests using fake Supabase installed before router import: zero/inclusive boundaries, null defaults, kilometers conversion, empty search to null/whitespace preservation, exact Args, raw empty/null/ordered results, no detail/gallery/view effects.
- [x] Cover missing/malformed/out-of-range/nonfinite coordinates, invalid UUID/radius, requested coercion including repeated/structured inputs, invalid filters with no RPC, missing RPC and thrown promise failures.
- [x] Shared build exit 0; focused tests exit 0 (8 passed, 0 failed/cancelled/skipped/todo); shared and API typechecks exit 0 without diagnostics. No failures, fixes, RED claim, installs, or live clients. Full document/mirror readback accompanies this checkpoint before T2.

Runtime: offline loopback with fake Auth/DB only. Rollback: authored nearby schema/type/handler/route, one shared Functions entry, and nearby tests only; preserve map/gallery/click/slug/me contracts.

## T2 — Regressions, typechecks, and scope verification

State: locally verified; T1 dependency satisfied and its full document/mirror read back before T2.
- [x] All four business test files exited 0: 51 passed, 0 failed/cancelled/skipped/todo. Shared/API typechecks reran individually, both exit 0. Existing gallery compensation warnings came from negative-path fixtures, not service calls.
- [x] Final tracked diff/status/stat inspected: four tracked source files plus new nearby test and this document only. Exact routing/Args/normalization and raw order preserved, no RPC typing bypass or map schema changes. Existing map/me/slug regressions passed.
- [x] Source/test authored size: 208 additions and 1 deletion (209 changed lines); includes 169-line new test. Document is additional documentation scope. Full mirror/readbacks accompany this final checkpoint. No source edits after passing verification; only this receipt changed.

Runtime: same offline harness plus existing regressions. Rollback: T2 assertions/receipt only; T1 defines feature rollback. No commit or review PASS implied.

## Exact checks and receipts

From root, foreground PowerShell, installed dependencies only; verify `Test-Path -LiteralPath 'packages/shared'` before build.

```powershell
pnpm.cmd --filter @plataforma/shared build
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.nearby.test.ts
pnpm.cmd --filter @plataforma/api exec tsx --test src/modules/business/business.nearby.test.ts src/modules/business/business.moderation.test.ts src/modules/business/business.engagement.test.ts src/modules/business/business.spatial.test.ts
pnpm.cmd --filter @plataforma/shared exec tsc --noEmit --incremental false
pnpm.cmd --filter @plataforma/api exec tsc --noEmit --incremental false
git diff --check
```

Observed command results in the order above: shared build exit 0; focused nearby tests exit 0 (8/8); combined business tests exit 0 (51/51); shared typecheck exit 0; API typecheck exit 0; tracked whitespace exit 0. No failures or source fixes were needed. Typechecks produced no diagnostics. T1 also ran both typechecks successfully before its checkpoint.

Inspected `git status --short`, `git diff --stat`, `git diff --name-only`, and full tracked diff. Tracked diff is 39 additions/1 deletion across controller/routes/validation/shared types. New test adds 169 lines. No generated dist, frontend, SQL, lockfile, dependency or configuration changes appear in status. New-file whitespace checks `git diff --no-index --check -- NUL apps/api/src/modules/business/business.nearby.test.ts` and the same command for this document exit 1 for differences with no whitespace diagnostics (only LF/CRLF notices); tracked check exits 0. Final documentation update is followed by whitespace/status recheck. No formatter or normalizer ran; requested empty-search normalization is explicit in production code and tests, not a source-formatting pass.

## Acceptance and deployment gaps

T1/T2 have fresh passing offline evidence, exact user schema/normalization/RPC/raw response, and verified scope. Deployed function availability, public/APPROVED projection, grants/RLS, real spatial calculations and ascending order remain unverified; mocks cannot certify them. Large finite radius multiplication overflow remains the disclosed consequence of the exact schema, not an added validation policy. Parent handles RDD next. No live database certificate or review PASS is claimed.
