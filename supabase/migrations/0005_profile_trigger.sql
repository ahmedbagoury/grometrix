-- GROMETRIX Phase 1 - create a profile row for every new auth user.
--
-- public.profiles.email is not null and public.user_roles.user_id references
-- public.profiles, so an auth user without a profile row cannot be granted a role.
-- This trigger closes that gap for accounts created through sign-up, the admin API
-- or the dashboard.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$fn$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
