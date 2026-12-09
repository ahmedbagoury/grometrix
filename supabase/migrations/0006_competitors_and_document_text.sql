-- GROMETRIX increment 2 - consultant-maintained competitors, and documents that
-- carry their own text.
--
-- 1. Competitors stop being a free-text field the client fills in. The consultant
--    keeps a competitor record per business, with website, social profiles, a
--    relationship type and a fixed-shape analysis, plus an estimate of how many
--    competitors exist in the market. The client reads the set; it never writes it.
-- 2. Uploaded documents keep the text extracted from them in the browser, so a
--    company profile becomes citable evidence instead of a stored file.
-- 3. Profile completeness counts the consultant's market estimate rather than the
--    old free-text column, so scoring matches src/domain/scoring.ts.
--
-- Re-runnable: every statement is guarded.

alter table public.businesses
  add column if not exists competitor_count_estimate integer not null default 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'businesses_competitor_count_check'
  ) then
    alter table public.businesses
      add constraint businesses_competitor_count_check check (competitor_count_estimate >= 0);
  end if;
end
$$;

comment on column public.businesses.competitor_count_estimate is
  'Consultant-maintained estimate of how many competitors exist in this market.';

comment on column public.businesses.competitors is
  'Deprecated in increment 2: superseded by public.competitors. Kept so old rows are not destroyed.';

create table if not exists public.competitors (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  website text not null default '',
  socials jsonb not null default '{}'::jsonb,
  relationship text not null default 'direct' check (relationship in ('direct', 'indirect', 'adjacent')),
  notes text not null default '',
  -- Fixed shape so the analysis model can fill it later without a schema change:
  -- { positioning, audience, pricing, strengths, weaknesses, channels, source, updatedAt }
  analysis jsonb not null default '{}'::jsonb,
  approximate boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists competitors_business_idx on public.competitors (business_id);
create index if not exists competitors_client_idx on public.competitors (client_id);

drop trigger if exists competitors_touch on public.competitors;
create trigger competitors_touch
  before update on public.competitors
  for each row execute function public.touch_updated_at();

alter table public.competitors enable row level security;

drop policy if exists competitors_select on public.competitors;
create policy competitors_select on public.competitors for select
  using (public.can_access_business(business_id));

drop policy if exists competitors_admin_insert on public.competitors;
create policy competitors_admin_insert on public.competitors for insert
  with check (public.is_admin());

drop policy if exists competitors_admin_update on public.competitors;
create policy competitors_admin_update on public.competitors for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists competitors_admin_delete on public.competitors;
create policy competitors_admin_delete on public.competitors for delete
  using (public.is_admin());

alter table public.uploaded_documents
  add column if not exists extracted_text text not null default '',
  add column if not exists extraction_status text not null default 'none',
  add column if not exists extraction_note text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'uploaded_documents_extraction_status_check'
  ) then
    alter table public.uploaded_documents
      add constraint uploaded_documents_extraction_status_check
      check (extraction_status in ('none', 'extracted', 'empty', 'unsupported', 'failed'));
  end if;
end
$$;

comment on column public.uploaded_documents.extracted_text is
  'Text pulled out of the file in the browser at upload time, so the file is usable as evidence.';

-- Profile completeness now counts the consultant's market estimate.
create or replace function public.recompute_version_scores(p_version_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_version record;
  v_audit record;
  v_business record;
  v_categories jsonb := '[]'::jsonb;
  v_evidence jsonb;
  v_weighted numeric := 0;
  v_weight_total numeric := 0;
  v_assessed_total integer := 0;
  v_criteria_total integer := 0;
  v_profile integer := 0;
  v_profile_fields integer := 13;
  v_filled integer := 0;
  v_coverage integer := 0;
  v_confidence integer := 0;
  v_health integer;
  v_evidence_factor numeric := 0;
  v_findings integer := 0;
  v_scores jsonb;
begin
  select * into v_version from public.audit_versions where id = p_version_id;
  if v_version is null then
    raise exception 'Version % not found', p_version_id;
  end if;
  select * into v_audit from public.audits where id = v_version.audit_id;
  select * into v_business from public.businesses where id = v_version.business_id;

  -- profile completeness (same 13 fields the app counts)
  v_filled := (case when coalesce(v_business.name, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.industry, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.business_type, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.business_model, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.company_size, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.location, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.website, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.description, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.products_services, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.target_audience, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.competitor_count_estimate, 0) > 0 then 1 else 0 end)
    + (case when coalesce(v_business.goals, '') <> '' then 1 else 0 end)
    + (case when coalesce(v_business.stage, '') <> '' then 1 else 0 end);
  v_profile := round((v_filled::numeric / v_profile_fields) * 100);

  select coalesce(jsonb_agg(entry), '[]'::jsonb) into v_categories from (
    select jsonb_build_object(
      'key', c.key,
      'label', c.label,
      'weight', c.weight,
      'total', total_criteria,
      'assessed', assessed,
      'score', case
                 when not (c.key = any (v_audit.categories)) then null
                 when total_criteria = 0 or (assessed::numeric / total_criteria) < 0.5 then null
                 else round((rating_sum::numeric / (total_criteria * 4)) * 100)
               end,
      'state', case
                 when not (c.key = any (v_audit.categories)) then 'not_selected'
                 when total_criteria = 0 or (assessed::numeric / total_criteria) < 0.5 then 'insufficient_data'
                 else 'scored'
               end
    ) as entry
    from (
      select c.key,
             c.label,
             c.weight,
             jsonb_array_length(c.criteria) as total_criteria,
             coalesce(sum(case when a.rating is not null then 1 else 0 end), 0) as assessed,
             coalesce(sum(a.rating), 0) as rating_sum
      from public.audit_categories c
      left join public.criterion_assessments a
        on a.version_id = p_version_id and a.criterion_key in (select jsonb_array_elements_text(c.criteria))
      group by c.key, c.label, c.weight, c.criteria
    ) c
  ) ordered;

  -- weighted health score over scored categories only
  select coalesce(sum((entry ->> 'score')::numeric * greatest((entry ->> 'weight')::numeric, 0)), 0),
         coalesce(sum(greatest((entry ->> 'weight')::numeric, 0)), 0)
    into v_weighted, v_weight_total
  from jsonb_array_elements(v_categories) entry
  where entry ->> 'state' = 'scored';

  v_health := case when v_weight_total > 0 then round(v_weighted / v_weight_total) else null end;

  select coalesce(sum((entry ->> 'total')::integer), 0), coalesce(sum((entry ->> 'assessed')::integer), 0)
    into v_criteria_total, v_assessed_total
  from jsonb_array_elements(v_categories) entry
  where entry ->> 'state' <> 'not_selected';

  v_coverage := round(
    (case when v_criteria_total = 0 then 0 else v_assessed_total::numeric / v_criteria_total end) * 60
    + (v_profile::numeric / 100) * 40
  );

  select count(*),
         coalesce(avg(case evidence_source
                        when 'verified' then 1
                        when 'client_provided' then 0.6
                        when 'assumption' then 0.25
                        else 0
                      end), 0),
         jsonb_build_object(
           'verified', count(*) filter (where evidence_source = 'verified'),
           'client_provided', count(*) filter (where evidence_source = 'client_provided'),
           'assumption', count(*) filter (where evidence_source = 'assumption'),
           'missing', count(*) filter (where evidence_source = 'missing')
         )
    into v_findings, v_evidence_factor, v_evidence
  from public.audit_findings
  where version_id = p_version_id;

  v_confidence := round(least(1,
    (case when v_criteria_total = 0 then 0 else v_assessed_total::numeric / v_criteria_total end) * 40
    + v_evidence_factor * 60
  ) * 100);

  v_scores := jsonb_build_object(
    'healthScore', v_health,
    'coverage', v_coverage,
    'confidence', v_confidence,
    'categories', v_categories,
    'assessedCriteria', v_assessed_total,
    'totalCriteria', v_criteria_total,
    'findingsCount', v_findings,
    'evidenceMix', v_evidence,
    'profileCompleteness', v_profile,
    'computedAt', to_jsonb(now())
  );

  update public.audit_versions set scores = v_scores where id = p_version_id;
  return v_scores;
end;
$$;
