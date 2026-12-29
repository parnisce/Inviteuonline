-- Nuptera AI administration (Phase I): reports for the Super Admin and a per-agent monthly cap.
-- Privacy by design: the reports contain counts, tokens, costs, statuses and error codes. They never return conversation
-- text, memory, task titles or any other private wedding content, and no admin policy exists on those tables.
-- Every function checks is_super_admin() inside the database. Changes an admin makes are recorded in admin_logs.
-- Safe to re-run.

-- ---------- agent settings: validated model name, optional per-wedding monthly cap, audit trail ----------
alter table public.ai_agents add column if not exists monthly_cap_per_wedding integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ai_agents_cap_range') then
    alter table public.ai_agents add constraint ai_agents_cap_range check (monthly_cap_per_wedding is null or monthly_cap_per_wedding between 0 and 100000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ai_agents_model_format') then
    alter table public.ai_agents add constraint ai_agents_model_format check (model is null or model ~ '^[A-Za-z0-9._:-]{1,80}$');
  end if;
end $$;
drop trigger if exists admin_audit on public.ai_agents;
create trigger admin_audit after insert or update or delete on public.ai_agents for each row execute function public.log_admin_change();

-- Used by the ai-chat function (service role): has this wedding reached this agent's monthly cap?
create or replace function public.ai_agent_quota_ok(p_wedding uuid, p_agent text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare cap integer; used integer;
begin
  select monthly_cap_per_wedding into cap from public.ai_agents where id = p_agent;
  if cap is null then return jsonb_build_object('ok', true, 'cap', null, 'used', null); end if;
  select count(*) into used from public.ai_usage_logs where wedding_id = p_wedding and agent_id = p_agent and status = 'ok' and created_at >= date_trunc('month', now());
  return jsonb_build_object('ok', used < cap, 'cap', cap, 'used', used);
end $$;
revoke all on function public.ai_agent_quota_ok(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_agent_quota_ok(uuid, text) to service_role;

-- ---------- overview ----------
create or replace function public.admin_ai_overview(p_days integer default 30) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare d integer := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz; r jsonb;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  since := now() - make_interval(days => d);
  select jsonb_build_object(
    'days', d,
    'enabled', coalesce((select value = 'true'::jsonb from public.platform_settings where key = 'ai_enabled'), false),
    'default_model', (select value #>> '{}' from public.platform_settings where key = 'ai_default_model'),
    'totals', (select jsonb_build_object(
        'requests', count(*), 'ok', count(*) filter (where status = 'ok'), 'errors', count(*) filter (where status = 'error'),
        'blocked', count(*) filter (where status = 'blocked'), 'rate_limited', count(*) filter (where status = 'rate_limited'),
        'active_users', count(distinct user_id) filter (where status = 'ok'), 'active_weddings', count(distinct wedding_id) filter (where status = 'ok'),
        'input_tokens', coalesce(sum(input_tokens), 0), 'output_tokens', coalesce(sum(output_tokens), 0), 'est_cost_usd', coalesce(sum(est_cost_usd), 0),
        'avg_ms', coalesce(round(avg(duration_ms) filter (where status = 'ok'))::int, 0),
        'p95_ms', coalesce(round(percentile_cont(0.95) within group (order by duration_ms) filter (where status = 'ok'))::int, 0),
        'error_rate_percent', case when count(*) filter (where status in ('ok', 'error')) > 0
            then round(100.0 * count(*) filter (where status = 'error') / count(*) filter (where status in ('ok', 'error')), 1) end)
      from public.ai_usage_logs where created_at >= since),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(day, 'MM-DD'), 'value', n) order by day), '[]'::jsonb)
      from (select (created_at at time zone 'Asia/Manila')::date as day, count(*) as n from public.ai_usage_logs where created_at >= since and status = 'ok' group by 1) x),
    'daily_tokens', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(day, 'MM-DD'), 'value', t) order by day), '[]'::jsonb)
      from (select (created_at at time zone 'Asia/Manila')::date as day, sum(input_tokens + output_tokens) as t from public.ai_usage_logs where created_at >= since group by 1) x),
    'by_agent', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'title', a.title, 'enabled', a.enabled, 'model', a.model, 'cap', a.monthly_cap_per_wedding,
        'requests', coalesce(u.requests, 0), 'errors', coalesce(u.errors, 0), 'tokens', coalesce(u.tokens, 0), 'est_cost_usd', coalesce(u.cost, 0), 'avg_ms', coalesce(u.avg_ms, 0), 'last_used', u.last_used) order by a.sort), '[]'::jsonb)
      from public.ai_agents a left join (
        select agent_id, count(*) as requests, count(*) filter (where status = 'error') as errors, sum(input_tokens + output_tokens) as tokens, sum(est_cost_usd) as cost,
               round(avg(duration_ms) filter (where status = 'ok'))::int as avg_ms, max(created_at) as last_used
        from public.ai_usage_logs where created_at >= since group by agent_id) u on u.agent_id = a.id),
    'jobs', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) as n from public.ai_jobs group by 1) j),
    'pending_approvals', (select count(*) from public.ai_action_requests where status = 'pending' and expires_at > now()),
    'recommendations_open', (select count(*) from public.ai_recommendations where status = 'open')
  ) into r;
  return r;
end $$;
revoke all on function public.admin_ai_overview(integer) from public, anon;
grant execute on function public.admin_ai_overview(integer) to authenticated;

-- ---------- usage grouped by wedding, agent or model ----------
create or replace function public.admin_ai_usage(p_days integer default 30, p_group text default 'wedding') returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare d integer := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz; r jsonb;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_group not in ('wedding', 'agent', 'model') then raise exception 'invalid_group'; end if;
  since := now() - make_interval(days => d);
  if p_group = 'wedding' then
    select coalesce(jsonb_agg(row_to_json(x) order by x.requests desc), '[]'::jsonb) into r from (
      select u.wedding_id as key, coalesce(w.couple_name, '(deleted wedding)') as label, p.id as plan_id,
             count(*)::int as requests, count(*) filter (where u.status = 'error')::int as errors,
             coalesce(sum(u.input_tokens + u.output_tokens), 0)::bigint as tokens, coalesce(sum(u.est_cost_usd), 0) as est_cost_usd,
             (select count(*) from public.ai_usage_logs m where m.wedding_id = u.wedding_id and m.status = 'ok' and m.created_at >= date_trunc('month', now()))::int as month_used,
             coalesce(p.ai_monthly_messages, 0) as month_limit, max(u.created_at) as last_used
      from public.ai_usage_logs u
      left join public.weddings w on w.id = u.wedding_id
      left join public.subscriptions s on s.user_id = w.owner_id
      left join public.plans p on p.id = s.plan_id
      where u.created_at >= since and u.wedding_id is not null
      group by u.wedding_id, w.couple_name, p.id, p.ai_monthly_messages
      order by count(*) desc limit 200) x;
  else
    select coalesce(jsonb_agg(row_to_json(x) order by x.requests desc), '[]'::jsonb) into r from (
      select coalesce(case when p_group = 'agent' then agent_id else model end, '(none)') as key,
             coalesce(case when p_group = 'agent' then agent_id else model end, '(none)') as label,
             count(*)::int as requests, count(*) filter (where status = 'error')::int as errors,
             coalesce(sum(input_tokens + output_tokens), 0)::bigint as tokens, coalesce(sum(est_cost_usd), 0) as est_cost_usd,
             coalesce(round(avg(duration_ms) filter (where status = 'ok'))::int, 0) as avg_ms, max(created_at) as last_used
      from public.ai_usage_logs where created_at >= since
      group by 1 order by count(*) desc limit 200) x;
  end if;
  return r;
end $$;
revoke all on function public.admin_ai_usage(integer, text) from public, anon;
grant execute on function public.admin_ai_usage(integer, text) to authenticated;

-- ---------- jobs ----------
create or replace function public.admin_ai_jobs(p_status text default null) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('queued', 'running', 'succeeded', 'failed') then raise exception 'invalid_status'; end if;
  select coalesce(jsonb_agg(row_to_json(x) order by x.created_at desc), '[]'::jsonb) into r from (
    select j.id, j.kind, j.period_key, j.status, j.attempts, j.max_attempts, j.run_after, j.last_error, j.created_at, j.finished_at,
           coalesce(w.couple_name, '(deleted wedding)') as couple_name
    from public.ai_jobs j left join public.weddings w on w.id = j.wedding_id
    where p_status is null or j.status = p_status order by j.created_at desc limit 200) x;
  return r;
end $$;
revoke all on function public.admin_ai_jobs(text) from public, anon;
grant execute on function public.admin_ai_jobs(text) to authenticated;

-- Retry a failed job once more. Only failed jobs can be retried; the action is recorded in admin_logs.
create or replace function public.admin_ai_retry_job(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare j public.ai_jobs;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into j from public.ai_jobs where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if j.status <> 'failed' then raise exception 'not_failed'; end if;
  update public.ai_jobs set status = 'queued', attempts = 0, run_after = now(), last_error = null, locked_at = null, finished_at = null where id = p_id;
  insert into public.admin_logs (actor_id, action, table_name, record_id, old_data, new_data)
    values (auth.uid(), 'retry', 'ai_jobs', p_id::text, jsonb_build_object('status', 'failed', 'last_error', j.last_error), jsonb_build_object('status', 'queued'));
  return 'queued';
end $$;
revoke all on function public.admin_ai_retry_job(uuid) from public, anon;
grant execute on function public.admin_ai_retry_job(uuid) to authenticated;

-- ---------- security view: failures, permission blocks, approval records, tool/execution events ----------
-- Returns codes and counts only (no titles, payloads or message text). Opening it is itself written to admin_logs.
create or replace function public.admin_ai_security(p_days integer default 30) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d integer := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz; r jsonb;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  since := now() - make_interval(days => d);
  insert into public.admin_logs (actor_id, action, table_name, record_id, new_data) values (auth.uid(), 'view', 'ai_security', null, jsonb_build_object('days', d));
  select jsonb_build_object(
    'days', d,
    'block_reasons', (select coalesce(jsonb_agg(jsonb_build_object('reason', reason, 'count', n) order by n desc), '[]'::jsonb)
       from (select coalesce(error, 'unknown') as reason, count(*) as n from public.ai_usage_logs where created_at >= since and status = 'blocked' group by 1) b),
    'failed_requests', (select coalesce(jsonb_agg(row_to_json(f) order by f.created_at desc), '[]'::jsonb) from (
       select u.created_at, u.status, left(coalesce(u.error, ''), 200) as error, u.agent_id, u.model, u.duration_ms, coalesce(w.couple_name, '—') as couple_name
       from public.ai_usage_logs u left join public.weddings w on w.id = u.wedding_id
       where u.created_at >= since and u.status in ('error', 'blocked', 'rate_limited') order by u.created_at desc limit 50) f),
    'approvals_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) as n from public.ai_action_requests where created_at >= since group by 1) a),
    'approvals', (select coalesce(jsonb_agg(row_to_json(a) order by a.created_at desc), '[]'::jsonb) from (
       select q.created_at, q.action_type, q.status, q.agent_id, q.expires_at, coalesce(w.couple_name, '—') as couple_name
       from public.ai_action_requests q left join public.weddings w on w.id = q.wedding_id where q.created_at >= since order by q.created_at desc limit 50) a),
    'events', (select coalesce(jsonb_agg(row_to_json(e) order by e.created_at desc), '[]'::jsonb) from (
       select l.created_at, l.event, coalesce(l.detail ->> 'reason', l.detail ->> 'error', '') as detail, coalesce(w.couple_name, '—') as couple_name
       from public.ai_execution_logs l left join public.weddings w on w.id = l.wedding_id
       where l.created_at >= since and l.event in ('failed', 'blocked', 'rejected', 'expired') order by l.created_at desc limit 50) e)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_ai_security(integer) from public, anon;
grant execute on function public.admin_ai_security(integer) to authenticated;
