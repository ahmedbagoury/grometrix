-- GROMETRIX Phase 1 - server-side scoring, publishing and versioning.
-- These mirror src/domain/scoring.ts exactly; the TypeScript unit tests and
-- docs/SCORING.md are the reference for the rules.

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
    + (case when coalesce(v_business.competitors, '') <> '' then 1 else 0 end)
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

create or replace function public.publish_audit(p_audit_id uuid)
returns public.audits
language plpgsql
security definer
set search_path = public
as $$
declare
  v_audit record;
  v_version uuid;
  v_assessments integer;
  v_approved integer;
  v_result public.audits;
begin
  if not public.is_admin() then
    raise exception 'Only the consultant can publish an audit';
  end if;

  select * into v_audit from public.audits where id = p_audit_id;
  if v_audit is null then
    raise exception 'Audit not found';
  end if;

  v_version := v_audit.current_version_id;
  if v_version is null then
    raise exception 'This audit has no version to publish';
  end if;

  select count(*) into v_assessments
  from public.criterion_assessments
  where version_id = v_version and rating is not null;

  if v_assessments = 0 then
    raise exception 'Record at least one criterion assessment before publishing';
  end if;

  select count(*) into v_approved
  from public.audit_findings
  where version_id = v_version and status = 'approved';

  if v_approved = 0 then
    raise exception 'Approve at least one finding before publishing';
  end if;

  update public.audit_findings
     set status = 'published', updated_at = now()
   where version_id = v_version and status = 'approved';

  update public.audit_versions set published_at = now() where id = v_version;

  update public.audits
     set status = 'published', published_at = now(), updated_at = now()
   where id = p_audit_id
  returning * into v_result;

  perform public.recompute_version_scores(v_version);
  return v_result;
end;
$$;

create or replace function public.create_audit_version(p_audit_id uuid, p_note text default '')
returns public.audit_versions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_audit record;
  v_next integer;
  v_version public.audit_versions;
begin
  if not public.is_admin() then
    raise exception 'Only the consultant can create a version';
  end if;

  select * into v_audit from public.audits where id = p_audit_id;
  if v_audit is null then
    raise exception 'Audit not found';
  end if;

  select coalesce(max(version), 0) + 1 into v_next from public.audit_versions where audit_id = p_audit_id;

  insert into public.audit_versions (audit_id, business_id, version, note, created_by)
  values (p_audit_id, v_audit.business_id, v_next, coalesce(p_note, ''), auth.uid())
  returning * into v_version;

  insert into public.criterion_assessments (audit_id, version_id, category, criterion_key, rating, note)
  select audit_id, v_version.id, category, criterion_key, rating, note
  from public.criterion_assessments
  where version_id = v_audit.current_version_id;

  insert into public.audit_findings (
    audit_id, version_id, business_id, category, title, problem, evidence, evidence_source,
    evidence_reference, impact, recommendation, priority, effort, expected_impact, service, status
  )
  select audit_id, v_version.id, business_id, category, title, problem, evidence, evidence_source,
         evidence_reference, impact, recommendation, priority, effort, expected_impact, service,
         case when status = 'resolved' then 'resolved' else 'consultant_reviewed' end
  from public.audit_findings
  where version_id = v_audit.current_version_id;

  perform public.recompute_version_scores(v_version.id);

  update public.audits set current_version_id = v_version.id, updated_at = now() where id = p_audit_id;

  select * into v_version from public.audit_versions where id = v_version.id;
  return v_version;
end;
$$;
