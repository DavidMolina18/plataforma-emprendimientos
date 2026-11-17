-- PREPARED, NOT APPLIED. Deploy before the API that writes modality.
BEGIN;
ALTER TABLE public.businesses ADD COLUMN IF NOT EXISTS modality text;

-- Infer only previously unset rows; this cannot recover historical choices.
UPDATE public.businesses
SET modality = CASE
  WHEN location IS NOT NULL AND coalesce(cardinality(delivery_zones), 0) > 0 THEN 'HYBRID'
  WHEN location IS NOT NULL THEN 'PHYSICAL'
  WHEN coalesce(cardinality(delivery_zones), 0) > 0 THEN 'ONLINE'
  ELSE 'PHYSICAL'
END
WHERE modality IS NULL;

-- Revalidate on rerun; unexpected explicit values fail instead of being rewritten.
ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_modality_check;
ALTER TABLE public.businesses ADD CONSTRAINT businesses_modality_check
  CHECK (modality IN ('PHYSICAL', 'HYBRID', 'ONLINE'));
ALTER TABLE public.businesses ALTER COLUMN modality SET DEFAULT 'PHYSICAL';
ALTER TABLE public.businesses ALTER COLUMN modality SET NOT NULL;
COMMIT;
