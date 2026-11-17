# Persist exact future business modality

**PREPARED, NOT APPLIED.** Deploy `0003_business_modality.sql` before deploying API writes. No live schema, data, RLS or PostGIS validation has been performed.

## Assumptions and rollout

- `public.businesses` already has nullable PostGIS `location` and text-array `delivery_zones` from the spatial feature. Coordinates and address strings are not reliable modality evidence.
- Add the nullable text column, backfill unset rows, validate CHECK, then set default and NOT NULL in one transaction. Unexpected explicit values abort the transaction visibly.
- Non-null geometry plus nonempty zones infers HYBRID; geometry alone PHYSICAL; zones alone ONLINE; neither PHYSICAL. These are compatibility guesses, **not recovered historical selections**.
- Rerunning preserves every already stored valid choice, including HYBRID with empty zones. Future explicitly selected values are stored verbatim; omitted creates default PHYSICAL and omitted PATCH preserves the stored value.
- The existing bounds RPC and its unknown deployed projection are unchanged. Deployment still requires separately authorized database execution and verification of constraints, defaults, RLS/grants and PostGIS roundtrips.

## Rollback

Roll back application writers first. Dropping the column or restoring older data loses exact future choices; inference cannot recover them. No remote rollback or migration execution is authorized by this preparation.
