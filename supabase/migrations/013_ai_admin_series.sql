-- Nuptera AI admin overview: fill days with no activity in the charts.
-- Found while testing 011 on a real Postgres: the daily series only had points for days that had usage, so a quiet
-- month drew a one- or two-point chart. The series now has one point for every day of the period (zero when quiet), and
-- the totals use the same window (from the first Manila midnight of the period). Safe to re-run.

CREATE OR REPLACE FUNCTION public.admin_ai_overview(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d integer := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz; first_day date; r jsonb;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  first_day := (now() at time zone 'Asia/Manila')::date - (d - 1);
  since := first_day::timestamp at time zone 'Asia/Manila';   -- the window starts at the first midnight (Manila), so totals and charts cover the same days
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
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(g.day, 'MM-DD'), 'value', coalesce(x.n, 0)) order by g.day), '[]'::jsonb)
      from generate_series(first_day, (now() at time zone 'Asia/Manila')::date, interval '1 day') as g(day)
      left join (select (created_at at time zone 'Asia/Manila')::date as day, count(*) as n from public.ai_usage_logs where created_at >= since and status = 'ok' group by 1) x on x.day = g.day::date),
    'daily_tokens', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(g.day, 'MM-DD'), 'value', coalesce(x.t, 0)) order by g.day), '[]'::jsonb)
      from generate_series(first_day, (now() at time zone 'Asia/Manila')::date, interval '1 day') as g(day)
      left join (select (created_at at time zone 'Asia/Manila')::date as day, sum(coalesce(input_tokens, 0) + coalesce(output_tokens, 0)) as t from public.ai_usage_logs where created_at >= since group by 1) x on x.day = g.day::date),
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
end $function$;

revoke all on function public.admin_ai_overview(integer) from public, anon;
grant execute on function public.admin_ai_overview(integer) to authenticated;
