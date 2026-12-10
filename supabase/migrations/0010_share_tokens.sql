-- 0010: share links a client cannot guess.
--
-- The first cut built the slug in the browser from the business name plus four
-- base-36 characters. Exact lookup stopped listing, but four characters is
-- guessable, so the token is now generated here: 16 random bytes from the
-- database's cryptographic source, written as hex, which is 128 bits. The
-- readable company name stays in front of it.

-- pgcrypto lives in the extensions schema on Supabase, so the function's search
-- path includes it and gen_random_bytes resolves there.
create extension if not exists pgcrypto;

create or replace function public.create_scan_share(scan_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  base text;
  token text;
  candidate text;
begin
  if not public.is_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select lower(regexp_replace(coalesce(business_name, 'report'), '[^a-zA-Z0-9]+', '-', 'g'))
    into base
    from public.site_scans
   where id = scan_id;

  if base is null then
    raise exception 'no such scan' using errcode = 'P0002';
  end if;

  base := trim(both '-' from left(base, 40));
  if base = '' then
    base := 'report';
  end if;

  loop
    token := encode(gen_random_bytes(16), 'hex');
    candidate := base || '-' || token;
    exit when not exists (select 1 from public.site_scans where share_slug = candidate);
  end loop;

  update public.site_scans
     set share_slug = candidate,
         shared_at = now(),
         revoked_at = null
   where id = scan_id;

  return candidate;
end;
$$;

revoke all on function public.create_scan_share(uuid) from public;
grant execute on function public.create_scan_share(uuid) to authenticated;

-- The public read gives the client what the page shows and nothing else: no scan
-- id, no owner, no share fields.
drop function if exists public.get_shared_scan(text);

create function public.get_shared_scan(scan_slug text)
returns table (business_name text, url text, report jsonb, created_at timestamptz)
language sql
security definer
set search_path = public
stable
as $$
  select s.business_name, s.url, s.report, s.created_at
  from public.site_scans s
  where s.share_slug = scan_slug
    and s.revoked_at is null
  limit 1
$$;

revoke all on function public.get_shared_scan(text) from public;
grant execute on function public.get_shared_scan(text) to anon, authenticated;
