-- EverAfter · Phase 3 · Super Admin backend. Safe to re-run.
-- Security model: every admin capability is gated by public.is_super_admin() INSIDE Postgres
-- (RLS policies + security-definer functions). The browser never decides who is an admin.
-- Every admin write is recorded in admin_logs by a trigger the client cannot bypass.

create or replace function public.is_super_admin() returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'super_admin');
$$;
revoke all on function public.is_super_admin() from public;
grant execute on function public.is_super_admin() to authenticated;

-- ---------- profiles: status + admin visibility ----------
alter table public.profiles add column if not exists status text not null default 'active'
  check (status in ('active','suspended'));

drop policy if exists "profiles_admin_select" on public.profiles;
create policy "profiles_admin_select" on public.profiles for select using (public.is_super_admin());
drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles for update using (public.is_super_admin()) with check (public.is_super_admin());
drop policy if exists "user_roles_admin_select" on public.user_roles;
create policy "user_roles_admin_select" on public.user_roles for select using (public.is_super_admin());

-- Users must not be able to un-suspend themselves through the "update own profile" policy.
create or replace function public.protect_profile_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and not public.is_super_admin() then
    raise exception 'only a super admin can change account status' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists protect_profile_status on public.profiles;
create trigger protect_profile_status before update on public.profiles for each row execute function public.protect_profile_status();

-- ---------- plans: limits ----------
alter table public.plans add column if not exists storage_limit_mb integer;       -- null = unlimited
alter table public.plans add column if not exists collaborator_limit integer;     -- null = unlimited
alter table public.plans add column if not exists trial_days integer not null default 14;
update public.plans set storage_limit_mb = coalesce(storage_limit_mb, case id when 'basic' then 500 when 'pro' then 2000 else null end),
                        collaborator_limit = coalesce(collaborator_limit, case id when 'basic' then 2 when 'pro' then 4 else null end)
 where id in ('basic','pro');   -- DEVELOPMENT DEFAULTS; edit in Admin → Features & Limits
drop policy if exists "plans_admin_all" on public.plans;
create policy "plans_admin_all" on public.plans for all using (public.is_super_admin()) with check (public.is_super_admin());

-- ---------- core tables ----------
create table if not exists public.weddings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  couple_name text not null,
  wedding_date date,
  venue text,
  slug text unique,
  is_published boolean not null default false,
  guest_count integer not null default 0,
  storage_bytes bigint not null default 0,
  status text not null default 'active' check (status in ('active','suspended','archived')),
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists weddings_owner_idx on public.weddings (owner_id);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  wedding_id uuid references public.weddings (id) on delete set null,
  plan_id text not null references public.plans (id),
  status text not null default 'trialing' check (status in ('trialing','active','past_due','cancelled','expired')),
  billing_period text not null default 'monthly' check (billing_period in ('monthly','annual')),
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  cancelled_at timestamptz,
  discount_percent integer not null default 0 check (discount_percent between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists subscriptions_status_idx on public.subscriptions (status);

create table if not exists public.subscription_events (   -- subscription history (never deleted)
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event text not null,
  from_plan text, to_plan text, from_status text, to_status text,
  actor_id uuid, created_at timestamptz not null default now()
);
create index if not exists subscription_events_user_idx on public.subscription_events (user_id, created_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subscription_id uuid references public.subscriptions (id) on delete set null,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'PHP',
  status text not null default 'pending' check (status in ('paid','pending','failed','refunded')),
  provider text not null default 'manual' check (provider in ('xendit','stripe','manual')),
  provider_ref text,
  invoice_number text unique,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments (user_id);

create table if not exists public.invitation_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null, slug text not null unique,
  category text not null default 'classic',
  description text not null default '',
  is_premium boolean not null default false,
  is_published boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  discount_percent integer not null check (discount_percent between 1 and 100),
  plan_id text references public.plans (id),
  max_redemptions integer, redeemed_count integer not null default 0,
  expires_at timestamptz, is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text not null default '',
  audience text not null default 'all' check (audience in ('all','couples','coordinators')),
  is_published boolean not null default false,
  published_at timestamptz, created_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  subject text not null, body text not null default '',
  status text not null default 'open' check (status in ('open','pending','resolved','closed')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  key text primary key, value jsonb not null, updated_at timestamptz not null default now()
);
insert into public.platform_settings (key, value) values
  ('site_name', '"EverAfter"'), ('support_email', '"hello@everafter.app"'),
  ('maintenance_mode', 'false'), ('signups_enabled', 'true')
on conflict (key) do nothing;

create table if not exists public.admin_logs (
  id bigint generated always as identity primary key,
  actor_id uuid, action text not null, table_name text not null, record_id text,
  old_data jsonb, new_data jsonb, created_at timestamptz not null default now()
);
create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);

-- ---------- audit trigger: logs ONLY actions performed by a super admin ----------
create or replace function public.log_admin_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare rid text;
begin
  if auth.uid() is null or not public.is_super_admin() then return coalesce(new, old); end if;
  rid := coalesce((to_jsonb(coalesce(new, old)) ->> 'id'), (to_jsonb(coalesce(new, old)) ->> 'key'));
  insert into public.admin_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name, rid,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end; $$;

do $$ declare t text; begin
  foreach t in array array['profiles','plans','weddings','subscriptions','payments','invitation_templates','promo_codes','announcements','support_tickets','platform_settings'] loop
    execute format('drop trigger if exists admin_audit on public.%I', t);
    execute format('create trigger admin_audit after insert or update or delete on public.%I for each row execute function public.log_admin_change()', t);
  end loop; end $$;

-- ---------- subscription history ----------
create or replace function public.record_subscription_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.subscription_events (user_id, event, to_plan, to_status, actor_id) values (new.user_id, 'created', new.plan_id, new.status, auth.uid());
  elsif new.plan_id is distinct from old.plan_id or new.status is distinct from old.status or new.trial_ends_at is distinct from old.trial_ends_at then
    insert into public.subscription_events (user_id, event, from_plan, to_plan, from_status, to_status, actor_id)
    values (new.user_id, case when new.plan_id is distinct from old.plan_id then 'plan_changed' when new.status is distinct from old.status then 'status_changed' else 'trial_extended' end,
            old.plan_id, new.plan_id, old.status, new.status, auth.uid());
  end if;
  new.updated_at := now();
  return new;
end; $$;
drop trigger if exists subscription_history on public.subscriptions;
create trigger subscription_history before insert or update on public.subscriptions for each row execute function public.record_subscription_event();
-- (before-insert event rows reference new.user_id only, so ordering is safe)

-- ---------- RLS ----------
alter table public.weddings enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;
alter table public.payments enable row level security;
alter table public.invitation_templates enable row level security;
alter table public.promo_codes enable row level security;
alter table public.announcements enable row level security;
alter table public.support_tickets enable row level security;
alter table public.platform_settings enable row level security;
alter table public.admin_logs enable row level security;

do $$ declare t text; begin
  foreach t in array array['invitation_templates','promo_codes','announcements','support_tickets','platform_settings'] loop
    execute format('drop policy if exists "%1$s_admin_all" on public.%1$I', t);
    execute format('create policy "%1$s_admin_all" on public.%1$I for all using (public.is_super_admin()) with check (public.is_super_admin())', t);
  end loop;
  foreach t in array array['weddings','subscriptions','payments'] loop
    execute format('drop policy if exists "%1$s_admin_select" on public.%1$I', t);
    execute format('create policy "%1$s_admin_select" on public.%1$I for select using (public.is_super_admin())', t);
    execute format('drop policy if exists "%1$s_admin_update" on public.%1$I', t);
    execute format('create policy "%1$s_admin_update" on public.%1$I for update using (public.is_super_admin()) with check (public.is_super_admin())', t);
  end loop;
end $$;
drop policy if exists "subscriptions_admin_insert" on public.subscriptions;
create policy "subscriptions_admin_insert" on public.subscriptions for insert with check (public.is_super_admin());
drop policy if exists "subscription_events_admin_select" on public.subscription_events;
create policy "subscription_events_admin_select" on public.subscription_events for select using (public.is_super_admin());
drop policy if exists "admin_logs_admin_select" on public.admin_logs;
create policy "admin_logs_admin_select" on public.admin_logs for select using (public.is_super_admin());
-- No insert/update/delete policy on admin_logs / subscription_events: only triggers write them.

-- Owners can read their own rows (writes arrive with Phase 4 policies).
drop policy if exists "weddings_owner_select" on public.weddings;
create policy "weddings_owner_select" on public.weddings for select using (owner_id = auth.uid());
drop policy if exists "subscriptions_owner_select" on public.subscriptions;
create policy "subscriptions_owner_select" on public.subscriptions for select using (user_id = auth.uid());
drop policy if exists "payments_owner_select" on public.payments;
create policy "payments_owner_select" on public.payments for select using (user_id = auth.uid());
drop policy if exists "templates_public_read" on public.invitation_templates;
create policy "templates_public_read" on public.invitation_templates for select using (is_published);
drop policy if exists "announcements_read_published" on public.announcements;
create policy "announcements_read_published" on public.announcements for select to authenticated using (is_published);
drop policy if exists "tickets_owner_select" on public.support_tickets;
create policy "tickets_owner_select" on public.support_tickets for select using (user_id = auth.uid());
drop policy if exists "tickets_owner_insert" on public.support_tickets;
create policy "tickets_owner_insert" on public.support_tickets for insert with check (user_id = auth.uid() and status = 'open');

-- ---------- RPC: client list (joins auth.users, which clients cannot read) ----------
create or replace function public.admin_clients()
returns table (user_id uuid, full_name text, email text, status text, registered_at timestamptz, last_sign_in_at timestamptz,
               wedding_id uuid, couple_name text, wedding_date date, plan_id text, sub_status text, trial_ends_at timestamptz)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, p.email, p.status, p.created_at, u.last_sign_in_at,
         w.id, w.couple_name, w.wedding_date, s.plan_id, s.status, s.trial_ends_at
  from public.profiles p
  join auth.users u on u.id = p.id
  join public.user_roles r on r.user_id = p.id and r.role = 'couple_owner'
  left join lateral (select * from public.weddings w where w.owner_id = p.id order by w.created_at limit 1) w on true
  left join public.subscriptions s on s.user_id = p.id
  order by p.created_at desc;
end; $$;
revoke all on function public.admin_clients() from public;
grant execute on function public.admin_clients() to authenticated;

-- ---------- RPC: overview numbers (computed from real rows; zeros when empty) ----------
create or replace function public.admin_overview() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare months timestamptz[]; out jsonb;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  out := jsonb_build_object(
    'total_users',       (select count(*) from public.profiles),
    'total_couples',     (select count(distinct user_id) from public.user_roles where role in ('couple_owner','couple_member')),
    'wedding_accounts',  (select count(*) from public.weddings),
    'active_subs',       (select count(*) from public.subscriptions where status = 'active'),
    'trials',            (select count(*) from public.subscriptions where status = 'trialing'),
    'expired',           (select count(*) from public.subscriptions where status = 'expired'),
    'past_due',          (select count(*) from public.subscriptions where status = 'past_due'),
    'new_registrations', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'mrr', (select coalesce(round(sum((case when s.billing_period = 'annual' then p.annual_price / 12 else p.monthly_price end) * (1 - s.discount_percent / 100.0)), 2), 0)
            from public.subscriptions s join public.plans p on p.id = s.plan_id where s.status in ('active','past_due')),
    'conversion_rate', (select round(100.0 * count(*) filter (where status = 'active') / nullif(count(*), 0), 1) from public.subscriptions)
  );
  out := out || jsonb_build_object('arr', round((out ->> 'mrr')::numeric * 12, 2));
  out := out || jsonb_build_object(
    'revenue', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon YY'), 'value',
                 coalesce((select sum(amount) from public.payments where status = 'paid' and date_trunc('month', paid_at) = m), 0)) order by m), '[]')
                from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m),
    'registrations', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon YY'), 'value',
                 (select count(*) from public.profiles where date_trunc('month', created_at) = m)) order by m), '[]')
                from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m),
    'subscription_growth', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon YY'), 'value',
                 (select count(*) from public.subscriptions where date_trunc('month', created_at) = m)) order by m), '[]')
                from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m),
    'cancellations', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon YY'), 'value',
                 (select count(*) from public.subscriptions where date_trunc('month', cancelled_at) = m)) order by m), '[]')
                from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m),
    'trial_conversion', (select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m, 'Mon YY'),
                 'trials', (select count(*) from public.subscription_events where to_status = 'trialing' and date_trunc('month', created_at) = m),
                 'converted', (select count(*) from public.subscription_events where from_status = 'trialing' and to_status = 'active' and date_trunc('month', created_at) = m)) order by m), '[]')
                from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m),
    'plan_distribution', (select coalesce(jsonb_agg(jsonb_build_object('plan', p.name, 'value', (select count(*) from public.subscriptions s where s.plan_id = p.id and s.status in ('active','trialing','past_due'))) order by p.sort_order), '[]') from public.plans p)
  );
  return out;
end; $$;
revoke all on function public.admin_overview() from public;
grant execute on function public.admin_overview() to authenticated;
