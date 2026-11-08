-- Atomic view counter for businesses.
--
-- supabase-js cannot express `views_count = coalesce(views_count, 0) + 1`
-- in a plain PostgREST update without losing the read-modify-write safety,
-- so the API calls this SECURITY DEFINER function through .rpc() first.
--
-- Apply with: psql $SUPABASE_URL -f apps/api/sql/0001_atomic_increment_views.sql
-- (or paste into the Supabase SQL editor).
create or replace function public.increment_business_views(target_slug text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.businesses
  set views_count = coalesce(views_count, 0) + 1
  where slug = target_slug;
$$;
