-- Apply after 0001, using an explicitly authorized migration session only.
begin;

create table public.whatsapp_clicks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index whatsapp_clicks_business_id_idx on public.whatsapp_clicks(business_id);

create table public.business_gallery (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  image_url text not null check (length(image_url) between 1 and 2048),
  caption text check (length(caption) <= 200),
  display_order smallint not null check (display_order between 0 and 4),
  storage_path text not null unique,
  deleted_at timestamptz,
  constraint business_gallery_slot unique (business_id, display_order),
  constraint business_gallery_trusted_path check (
    storage_path ~ ('^gallery/' || business_id::text || '/' || id::text || '\.(jpg|png|webp)$')
  )
);
-- The five constrained unique slots cover ALL insert/update paths, including
-- service-role writes. Tombstones keep their slot until cleanup succeeds.
alter table public.whatsapp_clicks enable row level security;
alter table public.business_gallery enable row level security;
-- No direct client reads/policies: the API owns authorization and projections.
revoke all on public.whatsapp_clicks, public.business_gallery from public, anon, authenticated, service_role;
grant select on public.whatsapp_clicks to service_role;
grant select, update, delete on public.business_gallery to service_role;

create function public.record_whatsapp_click(target_business uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  -- SHARE blocks status updates/deletion until the insert commits.
  perform 1 from public.businesses
    where id = target_business and status = 'APPROVED' for share;
  if not found then return false; end if;
  insert into public.whatsapp_clicks(business_id) values (target_business);
  return true;
end;
$$;

create function public.add_business_gallery(
  target_business uuid, target_owner uuid, image_id uuid,
  target_url text, target_path text, target_caption text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare slot smallint; result public.business_gallery;
begin
  -- Recheck ownership under the same lock used to serialize slot allocation.
  perform 1 from public.businesses
    where id = target_business and owner_id = target_owner for update;
  if not found then raise exception 'Gallery ownership changed' using errcode = '42501'; end if;
  select s into slot from generate_series(0, 4) s
    where not exists (select 1 from public.business_gallery g
      where g.business_id = target_business and g.display_order = s)
    order by s limit 1;
  if slot is null then raise exception 'Gallery limit reached' using errcode = 'P0001'; end if;
  insert into public.business_gallery(id, business_id, image_url, storage_path, caption, display_order)
    values (image_id, target_business, target_url, target_path, target_caption, slot)
    returning * into result;
  return to_jsonb(result) - 'business_id' - 'storage_path' - 'deleted_at';
end;
$$;

create function public.public_business_gallery(target_business uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  perform 1 from public.businesses
    where id = target_business and status = 'APPROVED' for share;
  if not found then return null; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'image_url', image_url, 'caption', caption, 'display_order', display_order
  ) order by display_order, id), '[]'::jsonb) into result
    from public.business_gallery where business_id = target_business and deleted_at is null;
  return result;
end;
$$;

revoke all on function public.record_whatsapp_click(uuid) from public, anon, authenticated;
revoke all on function public.add_business_gallery(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.public_business_gallery(uuid) from public, anon, authenticated;
grant execute on function public.record_whatsapp_click(uuid) to service_role;
grant execute on function public.add_business_gallery(uuid, uuid, uuid, text, text, text) to service_role;
grant execute on function public.public_business_gallery(uuid) to service_role;
commit;

-- Rollback (destructive; back up events/metadata and clean gallery objects first):
-- drop function public.public_business_gallery(uuid);
-- drop function public.add_business_gallery(uuid, uuid, uuid, text, text, text);
-- drop function public.record_whatsapp_click(uuid);
-- drop table public.business_gallery, public.whatsapp_clicks;
-- Never drop the existing businesses table or its view counter function.

-- Public assets are downloaded through public Storage URLs.
-- Writes use the server-only service role after API ownership checks.
-- No browser SELECT/list or write policies are added.
begin;

do $business_assets_bucket$
declare
  bucket_name text;
  bucket_public boolean;
begin
  insert into storage.buckets (id, name, public)
    values ('business-assets', 'business-assets', true)
    on conflict (id) do nothing;

  select name, public into bucket_name, bucket_public
    from storage.buckets
    where id = 'business-assets'
    for update;

  if not found
    or bucket_name is distinct from 'business-assets'
    or bucket_public is distinct from true then
    raise exception 'Storage bucket business-assets must already be public with matching id/name; review its configuration manually';
  end if;
end;
$business_assets_bucket$;

commit;
