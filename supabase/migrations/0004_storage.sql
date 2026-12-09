-- GROMETRIX Phase 1 - private document storage.
-- Files live in a private bucket. Access is granted per object through policies,
-- and the app reads them through short-lived signed URLs (10 minutes).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-documents',
  'business-documents',
  false,
  15728640,
  array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/csv',
        'image/png','image/jpeg','image/webp','text/plain']
)
on conflict (id) do nothing;

-- Re-runnable: each policy is dropped and recreated so a second run is safe.
-- Path convention: <client_id>/<business_id>/<timestamp>-<filename>
drop policy if exists "documents read own" on storage.objects;
create policy "documents read own" on storage.objects for select
  using (
    bucket_id = 'business-documents'
    and public.can_access_client((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "documents upload own" on storage.objects;
create policy "documents upload own" on storage.objects for insert
  with check (
    bucket_id = 'business-documents'
    and public.can_access_client((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "documents delete own" on storage.objects;
create policy "documents delete own" on storage.objects for delete
  using (
    bucket_id = 'business-documents'
    and public.can_access_client((storage.foldername(name))[1]::uuid)
  );
