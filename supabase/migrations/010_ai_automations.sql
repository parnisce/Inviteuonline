-- Nuptera AI automations (Phase H): a durable job queue and the recommendations the jobs produce.
-- Jobs are computed from the couple's own records. They never call the AI provider and never send anything outside Nuptera.
-- They run only when the platform setting ai_enabled is true AND the wedding's plan includes ai_copilot.
-- Safe to re-run.

-- ---------- recommendations (what the couple sees) ----------
create table if not exists public.ai_recommendations (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  kind text not null check (kind in ('briefing', 'budget_alert', 'rsvp_followup', 'vendor_followup', 'schedule_alert', 'weekly_report')),
  severity text not null default 'info' check (severity in ('info', 'attention', 'urgent')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 4000),
  draft text check (draft is null or char_length(draft) <= 4000),          -- a prepared message the couple may copy; never sent by Nuptera
  data jsonb not null default '{}'::jsonb,
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  status text not null default 'open' check (status in ('open', 'dismissed', 'done')),
  created_at timestamptz not null default now(),
  unique (wedding_id, dedupe_key)
);
create index if not exists ai_recs_wedding_idx on public.ai_recommendations (wedding_id, status, created_at desc);

-- ---------- jobs (durable, retried, idempotent per wedding + kind + period) ----------
create table if not exists public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  kind text not null check (kind in ('daily_briefing', 'weekly_report')),
  period_key text not null check (char_length(period_key) between 1 and 20),   -- '2027-01-10' or '2027-W02'
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  result jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (wedding_id, kind, period_key)
);
create index if not exists ai_jobs_queue_idx on public.ai_jobs (status, run_after);

-- ---------- RLS ----------
alter table public.ai_recommendations enable row level security;
alter table public.ai_jobs enable row level security;
drop policy if exists ai_recs_read on public.ai_recommendations;
create policy ai_recs_read on public.ai_recommendations for select to authenticated using (public.is_couple(wedding_id));
drop policy if exists ai_jobs_admin_read on public.ai_jobs;
create policy ai_jobs_admin_read on public.ai_jobs for select to authenticated using (public.is_super_admin());

revoke all on public.ai_recommendations, public.ai_jobs from anon, authenticated;
grant select on public.ai_recommendations, public.ai_jobs to authenticated;

-- ---------- the couple can mark a recommendation done or dismissed (and nothing else about it) ----------
create or replace function public.ai_set_recommendation_status(p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  if p_status not in ('open', 'dismissed', 'done') then raise exception 'invalid_status'; end if;
  select wedding_id into w from public.ai_recommendations where id = p_id;
  if w is null or not public.is_couple(w) or not public.account_active() then raise exception 'forbidden'; end if;
  update public.ai_recommendations set status = p_status where id = p_id;
  return true;
end $$;
revoke all on function public.ai_set_recommendation_status(uuid, text) from public, anon;
grant execute on function public.ai_set_recommendation_status(uuid, text) to authenticated;

-- ---------- enqueue: one daily job per eligible wedding, plus a weekly job on Mondays ----------
-- Eligible: platform switch on, plan includes ai_copilot, subscription writable, wedding not already over.
create or replace function public.ai_enqueue_automations(p_today date) returns integer
language plpgsql security definer set search_path = '' as $$
declare en boolean; n integer := 0; c integer; w record;
begin
  select coalesce((select value = 'true'::jsonb from public.platform_settings where key = 'ai_enabled'), false) into en;
  if not en then return 0; end if;
  for w in select id from public.weddings where (wedding_date is null or wedding_date >= p_today - 1) loop
    if not (public.wedding_writable(w.id) and public.has_feature(w.id, 'ai_copilot')) then continue; end if;
    insert into public.ai_jobs (wedding_id, kind, period_key) values (w.id, 'daily_briefing', to_char(p_today, 'YYYY-MM-DD')) on conflict do nothing;
    get diagnostics c = row_count; n := n + c;
    if extract(isodow from p_today) = 1 then
      insert into public.ai_jobs (wedding_id, kind, period_key) values (w.id, 'weekly_report', to_char(p_today, 'IYYY"-W"IW')) on conflict do nothing;
      get diagnostics c = row_count; n := n + c;
    end if;
  end loop;
  return n;
end $$;
revoke all on function public.ai_enqueue_automations(date) from public, anon, authenticated;
grant execute on function public.ai_enqueue_automations(date) to service_role;

-- ---------- claim: lock a few due jobs (and rescue jobs stuck "running" for over 10 minutes) ----------
create or replace function public.ai_claim_jobs(p_limit integer default 10) returns setof public.ai_jobs
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_jobs set status = 'failed', last_error = coalesce(last_error, 'timed out'), finished_at = now()
    where status = 'running' and locked_at < now() - interval '10 minutes' and attempts >= max_attempts;
  return query
    update public.ai_jobs j set status = 'running', locked_at = now(), attempts = j.attempts + 1
    where j.id in (
      select id from public.ai_jobs
      where (status = 'queued' and run_after <= now()) or (status = 'running' and locked_at < now() - interval '10 minutes' and attempts < max_attempts)
      order by run_after limit greatest(1, least(p_limit, 50)) for update skip locked)
    returning j.*;
end $$;
revoke all on function public.ai_claim_jobs(integer) from public, anon, authenticated;
grant execute on function public.ai_claim_jobs(integer) to service_role;

-- ---------- finish: success, retry with back-off, or give up ----------
create or replace function public.ai_finish_job(p_id uuid, p_ok boolean, p_result jsonb default null, p_error text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs; s text;
begin
  select * into j from public.ai_jobs where id = p_id for update;
  if not found then return 'not_found'; end if;
  if p_ok then
    update public.ai_jobs set status = 'succeeded', result = p_result, last_error = null, locked_at = null, finished_at = now() where id = p_id;
    return 'succeeded';
  end if;
  if j.attempts >= j.max_attempts then s := 'failed'; else s := 'queued'; end if;
  update public.ai_jobs set status = s, last_error = left(coalesce(p_error, 'error'), 500), locked_at = null,
    run_after = now() + (interval '5 minutes' * power(3, greatest(j.attempts - 1, 0))), finished_at = case when s = 'failed' then now() end
    where id = p_id;
  return s;
end $$;
revoke all on function public.ai_finish_job(uuid, boolean, jsonb, text) from public, anon, authenticated;
grant execute on function public.ai_finish_job(uuid, boolean, jsonb, text) to service_role;

-- ---------- housekeeping: old finished jobs and old dismissed recommendations ----------
create or replace function public.ai_prune_automations() returns integer
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer;
begin
  delete from public.ai_jobs where status in ('succeeded', 'failed') and finished_at < now() - interval '60 days'; get diagnostics a = row_count;
  delete from public.ai_recommendations where status <> 'open' and created_at < now() - interval '120 days'; get diagnostics b = row_count;
  return a + b;
end $$;
revoke all on function public.ai_prune_automations() from public, anon, authenticated;
grant execute on function public.ai_prune_automations() to service_role;
