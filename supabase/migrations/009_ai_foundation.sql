-- Nuptera · 009 · AI Copilot foundation. Safe to re-run.
-- Nothing here is reachable until the platform setting `ai_enabled` is set to true (it defaults to false).
-- Design rules: (1) the browser can READ its own AI data but never write it; all writes go through the Edge Functions
-- (service role). (2) Approved actions are executed by ai_resolve_action() inside one database transaction, with the
-- wedding id taken from the stored request row, never from the payload. (3) Usage is logged so cost can be audited.

-- ---------- switches, plan limits, entitlement ----------
insert into public.platform_settings (key, value) values
  ('ai_enabled', 'false'),                       -- master kill switch (Admin → Platform Settings)
  ('ai_default_model', '"claude-sonnet-5-6"')    -- used when an agent has no model of its own
on conflict (key) do nothing;

alter table public.plans add column if not exists ai_monthly_messages integer not null default 0 check (ai_monthly_messages >= 0);
-- DEVELOPMENT DEFAULTS; edit in Admin → Plans.
update public.plans set ai_monthly_messages = case id when 'pro' then 50 when 'premium' then 300 else ai_monthly_messages end
  where ai_monthly_messages = 0 and id in ('pro', 'premium');
update public.plans set feature_keys = array_append(feature_keys, 'ai_copilot')
  where id in ('pro', 'premium') and not ('ai_copilot' = any (feature_keys));

-- ---------- agents (display + admin-editable extras; the tool allow-lists live in code, not here) ----------
create table if not exists public.ai_agents (
  id text primary key check (id in ('nia', 'budget', 'vera', 'gia', 'lumi', 'eli')),
  name text not null, title text not null, description text not null,
  instructions text not null default '' check (length(instructions) <= 4000),   -- extra instructions an admin may add
  model text,                                                                     -- null = platform default
  enabled boolean not null default true, sort integer not null default 0,
  updated_at timestamptz not null default now());
insert into public.ai_agents (id, name, title, description, sort) values
  ('nia',    'NIA',    'Wedding Planner',    'Your central planner. Reviews your progress, spots what is overdue or coming up, and recommends your next steps.', 1),
  ('budget', 'Budget', 'Financial Planner',  'Reviews your budget and payments, flags overspending and upcoming costs. All totals are calculated by Nuptera, never guessed.', 2),
  ('vera',   'Vera',   'Vendor Manager',     'Organises your vendors, compares quotations and drafts inquiry messages. Never claims availability it cannot verify.', 3),
  ('gia',    'Gia',    'Guest Manager',      'Tracks RSVPs, finds guests who have not replied and drafts reminders. Nothing is sent without your approval.', 4),
  ('lumi',   'Lumi',   'Wedding Designer',   'Suggests themes, colour palettes, styling and invitation wording.', 5),
  ('eli',    'Eli',    'Event Coordinator',  'Builds your wedding-day timeline and points out overlapping or missing items.', 6)
on conflict (id) do nothing;

-- ---------- conversations and messages (private to the user who started them) ----------
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  agent_id text not null references public.ai_agents (id),
  title text not null default 'New conversation',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists ai_conversations_user_idx on public.ai_conversations (wedding_id, user_id, updated_at desc);

create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text not null check (length(content) <= 20000),
  tool_name text, tool_calls jsonb,
  created_at timestamptz not null default now());
create index if not exists ai_messages_conv_idx on public.ai_messages (conversation_id, created_at);

-- ---------- action requests: what the AI proposes, awaiting a human decision ----------
create table if not exists public.ai_action_requests (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  conversation_id uuid references public.ai_conversations (id) on delete set null,
  agent_id text not null references public.ai_agents (id),
  requested_by uuid not null references auth.users (id) on delete cascade,
  action_type text not null check (action_type in ('create_task', 'save_memory')),
  title text not null check (length(title) between 1 and 200),
  description text not null default '' check (length(description) <= 1000),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'executing', 'executed', 'failed')),
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  expires_at timestamptz not null default (now() + interval '7 days'),
  decided_by uuid references auth.users (id) on delete set null, decided_at timestamptz,
  executed_at timestamptz, result jsonb, error text,
  created_at timestamptz not null default now(),
  unique (wedding_id, idempotency_key));
create index if not exists ai_actions_wedding_idx on public.ai_action_requests (wedding_id, status, created_at desc);

create table if not exists public.ai_execution_logs (
  id uuid primary key default gen_random_uuid(),
  action_request_id uuid references public.ai_action_requests (id) on delete cascade,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  event text not null check (event in ('proposed', 'approved', 'rejected', 'expired', 'executed', 'failed', 'blocked')),
  actor uuid, detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now());
create index if not exists ai_exec_logs_idx on public.ai_execution_logs (wedding_id, created_at desc);

-- ---------- usage (cost and quota); no message text is stored here ----------
create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid references public.weddings (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  agent_id text, model text,
  input_tokens integer not null default 0, output_tokens integer not null default 0,
  est_cost_usd numeric(10, 6) not null default 0, duration_ms integer not null default 0,
  status text not null check (status in ('ok', 'error', 'blocked', 'rate_limited')),
  error text, created_at timestamptz not null default now());
create index if not exists ai_usage_wedding_idx on public.ai_usage_logs (wedding_id, created_at desc);
create index if not exists ai_usage_time_idx on public.ai_usage_logs (created_at desc);

-- ---------- wedding memory: what Nuptera remembers; couples can read, add, edit and delete ----------
create table if not exists public.ai_memory (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  kind text not null default 'fact' check (kind in ('preference', 'decision', 'fact', 'style')),
  content text not null check (length(content) between 1 and 1000),
  source text not null default 'user' check (source in ('user', 'ai')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists ai_memory_wedding_idx on public.ai_memory (wedding_id, created_at desc);

-- ---------- row level security ----------
alter table public.ai_agents enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.ai_action_requests enable row level security;
alter table public.ai_execution_logs enable row level security;
alter table public.ai_usage_logs enable row level security;
alter table public.ai_memory enable row level security;

create or replace function public.ai_owns_conversation(c uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.ai_conversations x where x.id = c and x.user_id = auth.uid() and public.is_couple(x.wedding_id));
$$;
revoke all on function public.ai_owns_conversation(uuid) from public, anon;
grant execute on function public.ai_owns_conversation(uuid) to authenticated;

drop policy if exists ai_agents_read on public.ai_agents;
create policy ai_agents_read on public.ai_agents for select to authenticated using (true);
drop policy if exists ai_agents_admin on public.ai_agents;
create policy ai_agents_admin on public.ai_agents for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists ai_conv_read on public.ai_conversations;
create policy ai_conv_read on public.ai_conversations for select to authenticated using (user_id = auth.uid() and public.is_couple(wedding_id));
drop policy if exists ai_conv_delete on public.ai_conversations;
create policy ai_conv_delete on public.ai_conversations for delete to authenticated using (user_id = auth.uid() and public.is_couple(wedding_id));

drop policy if exists ai_msg_read on public.ai_messages;
create policy ai_msg_read on public.ai_messages for select to authenticated using (public.ai_owns_conversation(conversation_id));

drop policy if exists ai_actions_read on public.ai_action_requests;
create policy ai_actions_read on public.ai_action_requests for select to authenticated using (public.is_couple(wedding_id));

drop policy if exists ai_exec_read on public.ai_execution_logs;
create policy ai_exec_read on public.ai_execution_logs for select to authenticated using (public.is_couple(wedding_id) or public.is_super_admin());

drop policy if exists ai_usage_admin on public.ai_usage_logs;
create policy ai_usage_admin on public.ai_usage_logs for select to authenticated using (public.is_super_admin());

drop policy if exists ai_memory_read on public.ai_memory;
create policy ai_memory_read on public.ai_memory for select to authenticated using (public.is_couple(wedding_id));
drop policy if exists ai_memory_insert on public.ai_memory;
create policy ai_memory_insert on public.ai_memory for insert to authenticated
  with check (public.is_couple(wedding_id) and public.wedding_writable(wedding_id) and source = 'user' and created_by = auth.uid());
drop policy if exists ai_memory_update on public.ai_memory;
create policy ai_memory_update on public.ai_memory for update to authenticated
  using (public.is_couple(wedding_id) and public.wedding_writable(wedding_id)) with check (public.is_couple(wedding_id) and public.wedding_writable(wedding_id));
drop policy if exists ai_memory_delete on public.ai_memory;
create policy ai_memory_delete on public.ai_memory for delete to authenticated using (public.is_couple(wedding_id));

-- Belt and braces: the browser has no write access to anything that the AI or the approval flow owns.
revoke insert, update, delete on public.ai_conversations, public.ai_messages, public.ai_action_requests, public.ai_execution_logs, public.ai_usage_logs from anon, authenticated;
grant delete on public.ai_conversations to authenticated;
revoke all on public.ai_usage_logs, public.ai_execution_logs, public.ai_action_requests, public.ai_messages, public.ai_conversations, public.ai_memory, public.ai_agents from anon;

-- ---------- status for the UI ----------
create or replace function public.ai_status(p_wedding uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare en boolean; lim integer; used integer;
begin
  if not public.is_wedding_member(p_wedding, array['owner', 'partner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce((select value = 'true'::jsonb from public.platform_settings where key = 'ai_enabled'), false) into en;
  select p.ai_monthly_messages into lim from public.weddings wd
    join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = p_wedding;
  select count(*) into used from public.ai_usage_logs where wedding_id = p_wedding and status = 'ok' and created_at >= date_trunc('month', now());
  return jsonb_build_object('enabled', en, 'allowed', public.has_feature(p_wedding, 'ai_copilot'), 'limit', coalesce(lim, 0), 'used', used);
end; $$;
revoke all on function public.ai_status(uuid) from public, anon;
grant execute on function public.ai_status(uuid) to authenticated;

-- ---------- server-side gate used by the Edge Functions (service role only) ----------
create or replace function public.ai_authorize(p_user uuid, p_wedding uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare en boolean; lim integer; used integer;
begin
  select coalesce((select value = 'true'::jsonb from public.platform_settings where key = 'ai_enabled'), false) into en;
  if not en then return jsonb_build_object('ok', false, 'reason', 'ai_disabled'); end if;
  if not exists (select 1 from public.profiles where id = p_user and status = 'active') then return jsonb_build_object('ok', false, 'reason', 'account_inactive'); end if;
  if not exists (select 1 from public.wedding_members m where m.wedding_id = p_wedding and m.user_id = p_user and m.role in ('owner', 'partner')) then
    return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  if not public.has_feature(p_wedding, 'ai_copilot') then return jsonb_build_object('ok', false, 'reason', 'plan_required'); end if;
  select p.ai_monthly_messages into lim from public.weddings wd
    join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = p_wedding;
  select count(*) into used from public.ai_usage_logs where wedding_id = p_wedding and status = 'ok' and created_at >= date_trunc('month', now());
  if used >= coalesce(lim, 0) then return jsonb_build_object('ok', false, 'reason', 'quota_exceeded', 'limit', coalesce(lim, 0), 'used', used); end if;
  return jsonb_build_object('ok', true, 'limit', coalesce(lim, 0), 'used', used);
end; $$;
revoke all on function public.ai_authorize(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ai_authorize(uuid, uuid) to service_role;

-- ---------- approve / reject, and execute, in one transaction (service role only) ----------
create or replace function public.ai_resolve_action(p_action uuid, p_user uuid, p_decision text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.ai_action_requests%rowtype; new_id uuid; res jsonb;
begin
  if p_decision not in ('approve', 'reject') then raise exception 'bad_decision'; end if;
  select * into a from public.ai_action_requests where id = p_action for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  -- Permission is re-checked here, at the moment of execution, from the database (not from the browser or the model).
  if not exists (select 1 from public.profiles where id = p_user and status = 'active')
     or not exists (select 1 from public.wedding_members m where m.wedding_id = a.wedding_id and m.user_id = p_user and m.role in ('owner', 'partner')) then
    insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor, detail) values (a.id, a.wedding_id, 'blocked', p_user, '{"reason":"forbidden"}');
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  if a.status <> 'pending' then   -- already decided: never run twice, never run a rejected or expired request
    return jsonb_build_object('ok', a.status = 'executed', 'status', a.status, 'error', case when a.status = 'executed' then null else 'already_' || a.status end, 'result', a.result);
  end if;
  if a.expires_at <= now() then
    update public.ai_action_requests set status = 'expired' where id = a.id;
    insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor) values (a.id, a.wedding_id, 'expired', p_user);
    return jsonb_build_object('ok', false, 'status', 'expired', 'error', 'expired');
  end if;

  if p_decision = 'reject' then
    update public.ai_action_requests set status = 'rejected', decided_by = p_user, decided_at = now() where id = a.id;
    insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor) values (a.id, a.wedding_id, 'rejected', p_user);
    return jsonb_build_object('ok', true, 'status', 'rejected');
  end if;

  if not public.wedding_writable(a.wedding_id) then
    insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor, detail) values (a.id, a.wedding_id, 'blocked', p_user, '{"reason":"subscription_inactive"}');
    return jsonb_build_object('ok', false, 'error', 'subscription_inactive');
  end if;

  update public.ai_action_requests set status = 'executing', decided_by = p_user, decided_at = now() where id = a.id;
  insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor) values (a.id, a.wedding_id, 'approved', p_user);
  begin
    if a.action_type = 'create_task' then
      insert into public.tasks (wedding_id, title, category, due_date, priority, notes)
      values (a.wedding_id,
              left(btrim(a.payload ->> 'title'), 200),
              coalesce(nullif(left(btrim(coalesce(a.payload ->> 'category', '')), 60), ''), 'General'),
              nullif(a.payload ->> 'due_date', '')::date,
              coalesce(nullif(a.payload ->> 'priority', ''), 'medium'),
              left(coalesce(a.payload ->> 'notes', ''), 1000))
      returning id into new_id;
      res := jsonb_build_object('task_id', new_id);
    elsif a.action_type = 'save_memory' then
      insert into public.ai_memory (wedding_id, kind, content, source, created_by)
      values (a.wedding_id, coalesce(nullif(a.payload ->> 'kind', ''), 'fact'), left(btrim(a.payload ->> 'content'), 1000), 'ai', p_user)
      returning id into new_id;
      res := jsonb_build_object('memory_id', new_id);
    else
      raise exception 'unsupported_action';
    end if;
  exception when others then
    update public.ai_action_requests set status = 'failed', error = left(sqlerrm, 300) where id = a.id;
    insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor, detail) values (a.id, a.wedding_id, 'failed', p_user, jsonb_build_object('error', left(sqlerrm, 300)));
    return jsonb_build_object('ok', false, 'status', 'failed', 'error', 'execution_failed');
  end;
  update public.ai_action_requests set status = 'executed', executed_at = now(), result = res where id = a.id;
  insert into public.ai_execution_logs (action_request_id, wedding_id, event, actor, detail) values (a.id, a.wedding_id, 'executed', p_user, res);
  return jsonb_build_object('ok', true, 'status', 'executed', 'result', res);
end; $$;
revoke all on function public.ai_resolve_action(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ai_resolve_action(uuid, uuid, text) to service_role;

-- The AI Edge Functions call the existing rate limiter with the service role.
grant execute on function public.rate_limit(text, integer, integer) to service_role;
