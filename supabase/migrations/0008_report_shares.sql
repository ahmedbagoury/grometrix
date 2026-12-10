-- 0008: client share links.
--
-- One report, one link. The slug is the business name plus a short random
-- suffix, so it is readable but not guessable. Public reading goes through a
-- single function that takes an exact slug: there is no select policy for
-- anonymous callers, so a link cannot be used to list the other reports.

alter table public.site_scans add column if not exists share_slug text unique;
alter table public.site_scans add column if not exists shared_at timestamptz;
alter table public.site_scans add column if not exists revoked_at timestamptz;

create or replace function public.get_shared_scan(scan_slug text)
returns table (id uuid, url text, business_name text, report jsonb, created_at timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select s.id, s.url, s.business_name, s.report, s.created_at
  from public.site_scans s
  where s.share_slug = scan_slug
    and s.revoked_at is null
  limit 1
$$;

revoke all on function public.get_shared_scan(text) from public;
grant execute on function public.get_shared_scan(text) to anon, authenticated;

comment on function public.get_shared_scan(text) is
  'One shared report by exact slug. Anonymous callers get this and no table access.';
