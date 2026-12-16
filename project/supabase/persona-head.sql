-- Photoreal talking 3D head for the persona Chat page.
-- No new tables: the head settings live in site_settings.page (jsonb, key "head") and the head .zip is a
-- normal 'media' asset in the private persona-assets bucket, served through /api/media.
-- Safe to run more than once. Run supabase/hosted-assets.sql first if the persona-assets bucket is missing.

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'persona-assets') then
    raise exception 'The persona-assets bucket is missing. Run supabase/hosted-assets.sql first, then this file.';
  end if;
  if to_regclass('public.assets') is null then
    raise exception 'The assets table is missing. Run supabase/hosted-assets.sql first, then this file.';
  end if;
end $$;

-- Page settings column (already present on current installs).
alter table public.site_settings add column if not exists page jsonb not null default '{}';

-- The head .zip (about 4 MB) must be accepted by the bucket: ZIP type allowed, at least 50 MB per file.
update storage.buckets
set allowed_mime_types = case
      when allowed_mime_types is null or 'application/zip' = any(allowed_mime_types) then allowed_mime_types
      else array_append(allowed_mime_types, 'application/zip') end,
    file_size_limit = case
      when file_size_limit is null then null
      else greatest(file_size_limit, 52428800) end
where id = 'persona-assets';

-- Check: expect accepts_zip = true and max_mb >= 50 (or null = no limit).
select id,
       public,
       round(file_size_limit / 1048576.0) as max_mb,
       allowed_mime_types is null or 'application/zip' = any(allowed_mime_types) as accepts_zip
from storage.buckets
where id = 'persona-assets';
