-- 0007: site scans.
--
-- The one-input flow stores what it produced, so a report can be reopened and the
-- business it created can be traced back to the link that produced it. Scans are
-- consultant-only: they are the working record behind a report, not client data.

create table if not exists public.site_scans (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  business_id uuid references public.businesses(id) on delete set null,
  business_name text not null default '',
  report jsonb not null default '{}'::jsonb,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists site_scans_created_at_idx on public.site_scans (created_at desc);
create index if not exists site_scans_business_idx on public.site_scans (business_id);

alter table public.site_scans enable row level security;

drop policy if exists site_scans_select on public.site_scans;
create policy site_scans_select on public.site_scans
  for select using (public.is_admin());

drop policy if exists site_scans_insert on public.site_scans;
create policy site_scans_insert on public.site_scans
  for insert with check (public.is_admin() and created_by = auth.uid());

drop policy if exists site_scans_delete on public.site_scans;
create policy site_scans_delete on public.site_scans
  for delete using (public.is_admin());

comment on table public.site_scans is
  'One row per scan of one website: the readable report the one-input flow produced.';
