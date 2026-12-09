-- GROMETRIX Phase 1 - Row Level Security
-- The database, not the UI, is the security boundary. The anon key is public;
-- every read and write below is filtered by auth.uid().

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.current_client_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.clients where owner_user_id = auth.uid() limit 1;
$$;

create or replace function public.can_access_client(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin() or target = public.current_client_id();
$$;

create or replace function public.can_access_business(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (select 1 from public.businesses b where b.id = target and b.client_id = public.current_client_id())
    or exists (select 1 from public.business_members m where m.business_id = target and m.user_id = auth.uid());
$$;

create or replace function public.can_access_audit(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1 from public.audits a
      where a.id = target
        and a.client_id = public.current_client_id()
        and a.status = 'published'
    );
$$;

create or replace function public.client_sees_finding(status text)
returns boolean
language sql
immutable
as $$
  select status in ('published', 'client_acknowledged', 'resolved');
$$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.clients enable row level security;
alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.uploaded_documents enable row level security;
alter table public.audit_categories enable row level security;
alter table public.audits enable row level security;
alter table public.audit_versions enable row level security;
alter table public.criterion_assessments enable row level security;
alter table public.audit_findings enable row level security;
alter table public.action_plans enable row level security;
alter table public.action_items enable row level security;
alter table public.comments enable row level security;
alter table public.consultant_notes enable row level security;
alter table public.reports enable row level security;
alter table public.activity_logs enable row level security;

-- profiles -------------------------------------------------------------------
create policy profiles_self_select on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_self_update on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_all on public.profiles for all using (public.is_admin()) with check (public.is_admin());

-- user_roles -----------------------------------------------------------------
create policy user_roles_self on public.user_roles for select using (user_id = auth.uid() or public.is_admin());
create policy user_roles_admin on public.user_roles for all using (public.is_admin()) with check (public.is_admin());

-- clients --------------------------------------------------------------------
create policy clients_select on public.clients for select using (public.can_access_client(id));
create policy clients_admin_insert on public.clients for insert with check (public.is_admin());
create policy clients_update on public.clients for update
  using (public.can_access_client(id))
  with check (public.can_access_client(id));
create policy clients_admin_delete on public.clients for delete using (public.is_admin());

-- businesses -----------------------------------------------------------------
create policy businesses_select on public.businesses for select using (public.can_access_business(id));
create policy businesses_admin_insert on public.businesses for insert with check (public.is_admin());
create policy businesses_update on public.businesses for update
  using (public.can_access_business(id))
  with check (public.can_access_business(id));
create policy businesses_admin_delete on public.businesses for delete using (public.is_admin());

-- business_members -----------------------------------------------------------
create policy business_members_select on public.business_members for select using (public.can_access_business(business_id));
create policy business_members_admin on public.business_members for all using (public.is_admin()) with check (public.is_admin());

-- documents ------------------------------------------------------------------
create policy documents_select on public.uploaded_documents for select using (public.can_access_business(business_id));
create policy documents_insert on public.uploaded_documents for insert
  with check (public.can_access_business(business_id) and uploaded_by = auth.uid());
create policy documents_delete on public.uploaded_documents for delete using (public.can_access_business(business_id));

-- audit categories -----------------------------------------------------------
create policy audit_categories_read on public.audit_categories for select using (auth.uid() is not null);
create policy audit_categories_admin on public.audit_categories for all using (public.is_admin()) with check (public.is_admin());

-- audits ---------------------------------------------------------------------
create policy audits_select on public.audits for select using (
  public.is_admin() or (client_id = public.current_client_id() and status = 'published')
);
create policy audits_admin_insert on public.audits for insert with check (public.is_admin());
create policy audits_admin_update on public.audits for update using (public.is_admin()) with check (public.is_admin());
create policy audits_admin_delete on public.audits for delete using (public.is_admin());

-- audit versions -------------------------------------------------------------
create policy versions_select on public.audit_versions for select using (
  public.is_admin()
  or (
    published_at is not null
    and exists (select 1 from public.audits a where a.id = audit_id and a.client_id = public.current_client_id() and a.status = 'published')
  )
);
create policy versions_admin_write on public.audit_versions for all using (public.is_admin()) with check (public.is_admin());

-- criterion assessments (consultant only) ------------------------------------
create policy assessments_admin on public.criterion_assessments for all using (public.is_admin()) with check (public.is_admin());

-- findings -------------------------------------------------------------------
create policy findings_select on public.audit_findings for select using (
  public.is_admin()
  or (public.client_sees_finding(status) and public.can_access_audit(audit_id))
);
create policy findings_admin_insert on public.audit_findings for insert with check (public.is_admin());
create policy findings_update on public.audit_findings for update
  using (public.is_admin() or (public.client_sees_finding(status) and public.can_access_audit(audit_id)))
  with check (public.is_admin() or (public.client_sees_finding(status) and public.can_access_audit(audit_id)));
create policy findings_admin_delete on public.audit_findings for delete using (public.is_admin());

-- Clients may only move a published finding to client_acknowledged.
create or replace function public.guard_client_finding_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if new.status <> 'client_acknowledged' then
    raise exception 'Clients can only acknowledge a published finding';
  end if;

  if (new.title, new.problem, new.evidence, new.impact, new.recommendation, new.priority, new.effort, new.category)
     is distinct from
     (old.title, old.problem, old.evidence, old.impact, old.recommendation, old.priority, old.effort, old.category) then
    raise exception 'Clients cannot edit finding content';
  end if;

  return new;
end;
$$;

drop trigger if exists findings_client_guard on public.audit_findings;
create trigger findings_client_guard before update on public.audit_findings
for each row execute function public.guard_client_finding_update();

-- action plans and items -----------------------------------------------------
create policy action_plans_select on public.action_plans for select using (public.can_access_business(business_id));
create policy action_plans_admin on public.action_plans for all using (public.is_admin()) with check (public.is_admin());

create policy action_items_select on public.action_items for select using (public.can_access_business(business_id));
create policy action_items_admin_insert on public.action_items for insert with check (public.is_admin());
create policy action_items_update on public.action_items for update
  using (public.can_access_business(business_id))
  with check (public.can_access_business(business_id));
create policy action_items_admin_delete on public.action_items for delete using (public.is_admin());

create or replace function public.guard_client_action_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_admin() then
    return new;
  end if;

  if (new.title, new.description, new.priority, new.effort, new.owner, new.due_date, new.horizon, new.expected_impact)
     is distinct from
     (old.title, old.description, old.priority, old.effort, old.owner, old.due_date, old.horizon, old.expected_impact) then
    raise exception 'Clients can only change status and their own decision';
  end if;

  return new;
end;
$$;

drop trigger if exists action_items_client_guard on public.action_items;
create trigger action_items_client_guard before update on public.action_items
for each row execute function public.guard_client_action_update();

-- comments -------------------------------------------------------------------
create policy comments_select on public.comments for select using (public.can_access_business(business_id));
create policy comments_insert on public.comments for insert
  with check (public.can_access_business(business_id) and author_id = auth.uid());

-- consultant notes (admin only, never visible to clients) --------------------
create policy notes_admin on public.consultant_notes for all using (public.is_admin()) with check (public.is_admin());

-- reports --------------------------------------------------------------------
create policy reports_select on public.reports for select using (public.can_access_business(business_id));
create policy reports_insert on public.reports for insert
  with check (public.can_access_business(business_id) and generated_by = auth.uid());

-- activity log ---------------------------------------------------------------
create policy activity_select on public.activity_logs for select using (
  public.is_admin() or client_id = public.current_client_id()
);
create policy activity_insert on public.activity_logs for insert with check (actor_id = auth.uid());
