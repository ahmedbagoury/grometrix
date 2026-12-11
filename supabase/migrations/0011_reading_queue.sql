-- 0011: the reading queue.
--
-- The free models have a daily ceiling. A scan whose written reading did not land
-- is held here, keyed by the scan it belongs to, and the worker
-- (functions/reading-retry) picks it up after the reset and writes the finished
-- reading onto the same scan, so the client link never changes.
--
-- The table already exists in the project; this migration is the record of it and
-- is safe to run twice.

create table if not exists public.reading_queue (
  scan_id uuid primary key references public.site_scans(id) on delete cascade,
  url text not null,
  state text not null default 'pending' check (state in ('pending', 'running', 'done', 'failed')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_note text,
  updated_at timestamptz not null default now()
);

create index if not exists reading_queue_due_idx on public.reading_queue (state, next_attempt_at);

alter table public.reading_queue enable row level security;

-- A consultant may queue a scan for their own project; the worker reads and
-- writes with the service role, which bypasses this.
drop policy if exists reading_queue_insert on public.reading_queue;
create policy reading_queue_insert on public.reading_queue
  for insert with check (public.is_admin() and exists (select 1 from public.site_scans s where s.id = scan_id));

drop policy if exists reading_queue_select on public.reading_queue;
create policy reading_queue_select on public.reading_queue
  for select using (public.is_admin());

comment on table public.reading_queue is
  'Scans whose written reading hit the free-tier ceiling, held until the reset.';
