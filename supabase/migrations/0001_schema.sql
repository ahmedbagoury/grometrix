-- GROMETRIX Phase 1 - schema
-- Run in the Supabase SQL editor, or with `supabase db push`.
-- Every table is protected by Row Level Security in 0002_rls.sql.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null check (role in ('admin', 'client')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Clients, businesses, membership
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_email text not null,
  contact_phone text not null default '',
  company_name text not null,
  status text not null default 'active' check (status in ('active', 'paused', 'archived')),
  owner_user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clients_owner_idx on public.clients (owner_user_id);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  industry text not null default '',
  business_type text not null default '',
  business_model text not null default '',
  company_size text not null default '',
  location text not null default '',
  website text not null default '',
  store_url text not null default '',
  landing_pages text not null default '',
  socials jsonb not null default '{}'::jsonb,
  description text not null default '',
  products_services text not null default '',
  target_audience text not null default '',
  competitors text not null default '',
  goals text not null default '',
  stage text check (stage in ('idea', 'early', 'growing', 'established', 'scaling') or stage is null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists businesses_client_idx on public.businesses (client_id);

create table if not exists public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'viewer' check (role in ('owner', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Documents (metadata; the bytes live in the private storage bucket)
-- ---------------------------------------------------------------------------
create table if not exists public.uploaded_documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  filename text not null,
  mime_type text not null default 'application/octet-stream',
  byte_size bigint not null default 0 check (byte_size >= 0),
  category text not null default 'other',
  storage_path text not null,
  note text not null default '',
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists documents_business_idx on public.uploaded_documents (business_id);

-- ---------------------------------------------------------------------------
-- Audits
-- ---------------------------------------------------------------------------
create table if not exists public.audit_categories (
  key text primary key,
  label text not null,
  weight integer not null default 0 check (weight >= 0 and weight <= 100),
  criteria jsonb not null default '[]'::jsonb
);

insert into public.audit_categories (key, label, weight, criteria) values
  ('brand', 'Brand Audit', 15, '["identity_consistency","positioning_clarity","messaging_quality","brand_assets"]'),
  ('digital_ux', 'Digital Presence & UX Audit', 20, '["website_clarity","mobile_experience","performance","conversion_paths","content_quality"]'),
  ('marketing', 'Marketing Audit', 20, '["channel_mix","targeting","content_engine","measurement","budget_efficiency"]'),
  ('sales_growth', 'Sales & Growth Audit', 15, '["pipeline_definition","followup_process","pricing_structure","retention"]'),
  ('finance', 'Business & Financial Audit', 15, '["bookkeeping_hygiene","margin_visibility","cashflow_forecast","cost_structure"]'),
  ('operations', 'Operations Audit', 15, '["process_documentation","tooling_integration","delivery_quality","capacity_planning"]'),
  ('market_competitor', 'Market & Competitor Intelligence', 0, '["competitor_mapping","differentiation","market_sizing"]')
on conflict (key) do update set label = excluded.label, weight = excluded.weight, criteria = excluded.criteria;

create table if not exists public.audits (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null,
  status text not null default 'draft' check (status in ('draft', 'analyzing', 'under_review', 'published', 'archived')),
  categories text[] not null default '{}',
  current_version_id uuid,
  summary text not null default '',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists audits_business_idx on public.audits (business_id);
create index if not exists audits_status_idx on public.audits (status);

create table if not exists public.audit_versions (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  version integer not null default 1 check (version > 0),
  note text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  published_at timestamptz,
  scores jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (audit_id, version)
);
create index if not exists versions_audit_idx on public.audit_versions (audit_id);

alter table public.audits
  drop constraint if exists audits_current_version_fk;
alter table public.audits
  add constraint audits_current_version_fk foreign key (current_version_id) references public.audit_versions (id) on delete set null;

create table if not exists public.criterion_assessments (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  version_id uuid not null references public.audit_versions (id) on delete cascade,
  category text not null references public.audit_categories (key),
  criterion_key text not null,
  rating integer check (rating between 0 and 4 or rating is null),
  note text not null default '',
  updated_at timestamptz not null default now(),
  unique (version_id, criterion_key)
);
create index if not exists assessments_version_idx on public.criterion_assessments (version_id);

create table if not exists public.audit_findings (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  version_id uuid not null references public.audit_versions (id) on delete cascade,
  business_id uuid not null references public.businesses (id) on delete cascade,
  category text not null references public.audit_categories (key),
  title text not null,
  problem text not null,
  evidence text not null default '',
  evidence_source text not null default 'missing' check (evidence_source in ('verified', 'client_provided', 'assumption', 'missing')),
  evidence_reference text not null default '',
  impact text not null,
  recommendation text not null,
  priority text not null check (priority in ('critical', 'high', 'medium', 'low')),
  effort text not null check (effort in ('low', 'medium', 'high')),
  expected_impact text not null default '',
  service text not null default '',
  status text not null default 'ai_generated' check (status in ('ai_generated', 'consultant_reviewed', 'approved', 'published', 'client_acknowledged', 'resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists findings_version_idx on public.audit_findings (version_id);
create index if not exists findings_audit_idx on public.audit_findings (audit_id);

-- ---------------------------------------------------------------------------
-- Action plans
-- ---------------------------------------------------------------------------
create table if not exists public.action_plans (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  audit_id uuid references public.audits (id) on delete set null,
  title text not null default 'Growth action plan',
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now()
);
create unique index if not exists action_plans_active_business_idx on public.action_plans (business_id) where status = 'active';

create table if not exists public.action_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  plan_id uuid references public.action_plans (id) on delete set null,
  audit_id uuid references public.audits (id) on delete set null,
  finding_id uuid references public.audit_findings (id) on delete set null,
  title text not null,
  description text not null default '',
  priority text not null default 'medium' check (priority in ('critical', 'high', 'medium', 'low')),
  effort text not null default 'medium' check (effort in ('low', 'medium', 'high')),
  expected_impact text not null default '',
  owner text not null default '',
  due_date date,
  horizon integer not null default 30 check (horizon in (30, 60, 90)),
  status text not null default 'not_started' check (status in ('not_started', 'in_progress', 'blocked', 'done')),
  accepted boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists action_items_business_idx on public.action_items (business_id);

-- Keep one active plan per business and attach new items to it.
create or replace function public.ensure_action_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.plan_id is null then
    select id into new.plan_id
    from public.action_plans
    where business_id = new.business_id and status = 'active'
    limit 1;

    if new.plan_id is null then
      insert into public.action_plans (business_id, audit_id)
      values (new.business_id, new.audit_id)
      returning id into new.plan_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists action_items_plan on public.action_items;
create trigger action_items_plan before insert on public.action_items
for each row execute function public.ensure_action_plan();

-- ---------------------------------------------------------------------------
-- Communication and internal notes
-- ---------------------------------------------------------------------------
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('finding', 'audit', 'business')),
  entity_id uuid not null,
  business_id uuid not null references public.businesses (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text not null default '',
  author_role text not null check (author_role in ('admin', 'client')),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists comments_entity_idx on public.comments (entity_type, entity_id);

create table if not exists public.consultant_notes (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits (id) on delete cascade,
  finding_id uuid references public.audit_findings (id) on delete set null,
  business_id uuid not null references public.businesses (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  audit_id uuid not null references public.audits (id) on delete cascade,
  version_id uuid not null references public.audit_versions (id) on delete cascade,
  type text not null check (type in ('executive_summary', 'detailed_audit', 'action_plan')),
  format text not null check (format in ('pdf', 'xlsx')),
  generated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default '',
  actor_role text not null check (actor_role in ('admin', 'client')),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  summary text not null,
  client_id uuid references public.clients (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists activity_client_idx on public.activity_logs (client_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['profiles', 'clients', 'businesses', 'audits', 'audit_findings', 'action_items']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', table_name, table_name);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', table_name, table_name);
  end loop;
end;
$$;
