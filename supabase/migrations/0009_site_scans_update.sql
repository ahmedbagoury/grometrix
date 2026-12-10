-- 0009: the consultant may edit his own scans.
--
-- Sharing a report writes share_slug on the scan row, and there was no update
-- policy on site_scans, so the first "Create client link" failed. Same gate as
-- the rest of the table: admins only.

drop policy if exists site_scans_update on public.site_scans;
create policy site_scans_update on public.site_scans
  for update
  using (is_admin())
  with check (is_admin());
