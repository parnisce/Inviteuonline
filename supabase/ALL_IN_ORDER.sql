-- ===== supabase/profiles.sql =====
-- ============================================================
-- Nuptera · profiles
-- Run once in Supabase Studio → SQL Editor → New query → Run.
-- Re-running is safe: everything below is drop-then-create or
-- conflict-guarded, so it never duplicates rows or policies.
-- ============================================================

-- 1) The table ------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text        not null default '',
  email      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2) Auto-create a profile at signup -------------------------
-- Pulls the name the Register form saved into user_metadata
-- (signUp options: { data: { full_name } }) plus the email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) Keep updated_at honest ----------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_updated_at on public.profiles;
create trigger set_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

-- 4) Backfill anyone who signed up before this ran -----------
insert into public.profiles (id, full_name, email)
select u.id,
       coalesce(u.raw_user_meta_data ->> 'full_name', ''),
       coalesce(u.email, '')
from auth.users u
on conflict (id) do nothing;

-- 5) Sanity check --------------------------------------------
-- Should list your users (including the unconfirmed QA account).
select id, full_name, email, created_at
from public.profiles
order by created_at desc
limit 10;

-- ===== supabase/migrations/001_plans.sql =====
-- Nuptera · Phase 1 · subscription plans (public pricing source of truth)
-- Run in Supabase Studio → SQL Editor. Safe to re-run.
create table if not exists public.plans (
  id            text primary key,            -- 'basic' | 'pro' | 'premium'
  name          text    not null,
  tagline       text    not null default '',
  monthly_price numeric(10,2) not null check (monthly_price >= 0),
  annual_price  numeric(10,2) not null check (annual_price  >= 0),
  currency      text    not null default 'PHP',
  guest_limit   integer,                      -- null = unlimited
  is_recommended boolean not null default false,
  is_active     boolean not null default true,
  sort_order    integer not null default 0,
  features      jsonb   not null default '[]'::jsonb,  -- ordered list of strings
  inherits_from text    references public.plans (id),  -- "Everything in X, plus:"
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.plans enable row level security;

-- Anyone (incl. signed-out visitors) may read ACTIVE plans. Writes: none from clients.
-- Super Admin edits arrive in Phase 3 through a role-checked server function.
drop policy if exists "plans_public_read" on public.plans;
create policy "plans_public_read" on public.plans for select using (is_active);

-- DEVELOPMENT SEED — replace through the Super Admin Plans & Pricing screen.
-- Annual = 10 months (2 months free) as a development default.
insert into public.plans (id,name,tagline,monthly_price,annual_price,guest_limit,is_recommended,sort_order,inherits_from,features) values
('basic','Basic','Plan the day, keep it on budget.',299,2990,100,false,1,null,
 '["Wedding dashboard","Wedding checklist","Budget management","Vendor management","Up to 100 guests","Basic reports"]'),
('pro','Pro','Invite and collect RSVPs online.',699,6990,300,false,2,'basic',
 '["Up to 300 guests","Digital wedding invitation","Online RSVP","Invitation QR code","Personalized wedding URL","Guest reminders","Meal preferences"]'),
('premium','Premium','The complete wedding-day experience.',1499,14990,null,true,3,'pro',
 '["Unlimited guests","Premium templates","Advanced invitation customization","Individual guest QR codes","QR check-in scanner","Seating planner","Coordinator access","Wedding day timeline","Digital guestbook","Guest photo sharing"]')
on conflict (id) do nothing;

-- ===== supabase/migrations/002_roles_and_profiles.sql =====
-- Nuptera · Phase 2 · roles + profile names. Safe to re-run.
-- Roles are assigned ONLY here (trigger) or by a Super Admin / SQL editor.
-- The client can read its own role but can never insert/update/delete roles.

alter table public.profiles add column if not exists first_name text not null default '';
alter table public.profiles add column if not exists last_name  text not null default '';

create table if not exists public.user_roles (
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('super_admin','couple_owner','couple_member','coordinator','checkin_staff')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);
create index if not exists user_roles_user_idx on public.user_roles (user_id);

alter table public.user_roles enable row level security;
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles for select using (auth.uid() = user_id);
-- No insert/update/delete policies: writes are impossible from the client.
revoke insert, update, delete on public.user_roles from anon, authenticated;

-- New signups become couple_owner. Metadata is NEVER trusted for roles.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare fn text := coalesce(new.raw_user_meta_data ->> 'first_name', '');
        ln text := coalesce(new.raw_user_meta_data ->> 'last_name', '');
begin
  insert into public.profiles (id, full_name, first_name, last_name, email)
  values (new.id, trim(fn || ' ' || ln) , fn, ln, coalesce(new.email, ''))
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'couple_owner')
  on conflict do nothing;
  return new;
end; $$;

-- Backfill existing users as couple_owner.
insert into public.user_roles (user_id, role)
select id, 'couple_owner' from auth.users on conflict do nothing;

-- To create your first Super Admin, run this MANUALLY in the SQL editor:
--   insert into public.user_roles (user_id, role)
--   select id, 'super_admin' from auth.users where email = 'you@example.com';

-- ===== supabase/migrations/003_admin.sql =====
-- Nuptera · Phase 3 · Super Admin backend. Safe to re-run.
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
  ('site_name', '"Nuptera"'), ('support_email', '""'),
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

-- ===== supabase/migrations/004_couple_app.sql =====
-- Nuptera · Phase 4 · tenant-isolated couple app. Safe to re-run.
-- Tenancy: every row carries wedding_id; RLS lets only members of that wedding in.
-- Entitlements: plans.feature_keys + subscription state are checked INSIDE the database
-- (has_feature / wedding_writable). The UI only mirrors them for convenience.

-- ---------- weddings: extra columns ----------
alter table public.weddings add column if not exists partner_one text not null default '';
alter table public.weddings add column if not exists partner_two text not null default '';
alter table public.weddings add column if not exists wedding_style text;
alter table public.weddings add column if not exists estimated_guests integer;
alter table public.weddings add column if not exists total_budget numeric(14,2) not null default 0;

create table if not exists public.wedding_members (
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner','partner','coordinator','checkin_staff')),
  created_at timestamptz not null default now(),
  primary key (wedding_id, user_id)
);
create index if not exists wedding_members_user_idx on public.wedding_members (user_id);
alter table public.wedding_members enable row level security;

-- ---------- helper functions ----------
create or replace function public.try_uuid(t text) returns uuid language plpgsql immutable as $$
begin return t::uuid; exception when others then return null; end; $$;

create or replace function public.account_active() returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active');
$$;

create or replace function public.is_wedding_member(w uuid, roles text[] default null) returns boolean
language sql security definer stable set search_path = '' as $$
  select public.account_active() and exists (
    select 1 from public.wedding_members m
    where m.wedding_id = w and m.user_id = auth.uid() and (roles is null or m.role = any (roles)));
$$;
create or replace function public.is_couple(w uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select public.is_wedding_member(w, array['owner','partner']);
$$;

-- Plans carry the feature keys that entitlement checks use.
alter table public.plans add column if not exists feature_keys text[] not null default '{}';
update public.plans set feature_keys = case id
  when 'pro' then array['invitation','rsvp','qr_public','custom_url','reminders','meals']
  when 'premium' then array['invitation','rsvp','qr_public','custom_url','reminders','meals','premium_templates','advanced_invitation','guest_qr','checkin','seating','coordinator','timeline','guestbook','photos']
  else feature_keys end
where feature_keys = '{}' and id in ('pro','premium');   -- DEVELOPMENT DEFAULTS; edit in Admin → Features & Limits

-- May this wedding currently WRITE? (account active, wedding active, subscription in good standing / unexpired trial)
create or replace function public.wedding_writable(w uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.weddings wd
    join public.profiles pr on pr.id = wd.owner_id and pr.status = 'active'
    join public.subscriptions s on s.user_id = wd.owner_id
    where wd.id = w and wd.status = 'active'
      and (s.status in ('active','past_due') or (s.status = 'trialing' and coalesce(s.trial_ends_at, now()) > now())));
$$;
create or replace function public.has_feature(w uuid, k text) returns boolean
language sql security definer stable set search_path = '' as $$
  select public.wedding_writable(w) and exists (
    select 1 from public.weddings wd
    join public.subscriptions s on s.user_id = wd.owner_id
    join public.plans p on p.id = s.plan_id
    where wd.id = w and k = any (p.feature_keys));
$$;
revoke all on function public.wedding_writable(uuid), public.has_feature(uuid, text) from public;
grant execute on function public.wedding_writable(uuid), public.has_feature(uuid, text) to anon, authenticated;
grant execute on function public.is_wedding_member(uuid, text[]), public.is_couple(uuid), public.account_active() to authenticated;

-- ---------- weddings policies + protections ----------
drop policy if exists "weddings_owner_select" on public.weddings;
drop policy if exists "weddings_member_select" on public.weddings;
create policy "weddings_member_select" on public.weddings for select using (public.is_wedding_member(id, array['owner','partner','coordinator','checkin_staff']));
drop policy if exists "weddings_couple_update" on public.weddings;
create policy "weddings_couple_update" on public.weddings for update using (public.is_couple(id) and public.wedding_writable(id)) with check (public.is_couple(id));

create or replace function public.protect_wedding_columns() returns trigger
language plpgsql set search_path = '' as $$   -- SECURITY INVOKER on purpose: current_user must be the caller's role
begin
  if public.is_super_admin() then return new; end if;
  if new.owner_id is distinct from old.owner_id or new.status is distinct from old.status or new.storage_bytes is distinct from old.storage_bytes
     or new.guest_count is distinct from old.guest_count or new.last_activity_at is distinct from old.last_activity_at then
    if current_user in ('postgres','service_role') then return new; end if;
    raise exception 'protected column' using errcode = '42501';
  end if;
  if new.slug is distinct from old.slug then
    if new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(new.slug) not between 3 and 60 then raise exception 'invalid_slug'; end if;
    if not public.has_feature(old.id, 'custom_url') then raise exception 'feature_not_in_plan:custom_url' using errcode = '42501'; end if;
  end if;
  return new;
end; $$;
drop trigger if exists protect_wedding_columns on public.weddings;
create trigger protect_wedding_columns before update on public.weddings for each row execute function public.protect_wedding_columns();

drop policy if exists "wedding_members_select" on public.wedding_members;
create policy "wedding_members_select" on public.wedding_members for select using (user_id = auth.uid() or public.is_couple(wedding_id));
-- no client writes: membership changes go through add/remove_wedding_member()

-- ---------- tenant tables ----------
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  title text not null, category text not null default 'General', due_date date,
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  status text not null default 'todo' check (status in ('todo','in_progress','done')),
  assigned_to uuid references auth.users (id) on delete set null, notes text not null default '', created_at timestamptz not null default now());
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  name text not null, category text not null default 'Other', contact_name text, email text, phone text,
  quotation numeric(14,2) not null default 0, contract_path text,
  booking_status text not null default 'inquiry' check (booking_status in ('inquiry','quoted','booked','confirmed','declined')),
  deadline date, notes text not null default '', created_at timestamptz not null default now());
create table if not exists public.vendor_payments (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  vendor_id uuid not null references public.vendors (id) on delete cascade, amount numeric(14,2) not null check (amount >= 0),
  due_date date, paid_on date, note text not null default '', created_at timestamptz not null default now());
create table if not exists public.budget_items (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  category text not null default 'Other', name text not null, estimated_cost numeric(14,2) not null default 0, actual_cost numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0, vendor_id uuid references public.vendors (id) on delete set null, payment_deadline date,
  receipt_path text, notes text not null default '', created_at timestamptz not null default now());
create table if not exists public.guest_groups (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  name text not null, side text not null default 'both' check (side in ('bride','groom','both')), created_at timestamptz not null default now());
create table if not exists public.seating_tables (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  name text not null, capacity integer not null default 8 check (capacity between 1 and 50), sort integer not null default 0, created_at timestamptz not null default now());
create table if not exists public.guests (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  group_id uuid references public.guest_groups (id) on delete set null, table_id uuid references public.seating_tables (id) on delete set null,
  first_name text not null, last_name text not null default '', email text, phone text,
  side text not null default 'both' check (side in ('bride','groom','both')),
  plus_ones_allowed integer not null default 0 check (plus_ones_allowed between 0 and 10),
  meal_preference text, dietary text,
  invitation_status text not null default 'not_sent' check (invitation_status in ('not_sent','sent')),
  rsvp_status text not null default 'pending' check (rsvp_status in ('pending','attending','declined')),
  attending_count integer not null default 0, rsvp_message text, rsvp_answers jsonb not null default '{}'::jsonb, rsvp_at timestamptz,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''), created_at timestamptz not null default now());
create index if not exists guests_wedding_idx on public.guests (wedding_id);
create index if not exists guests_email_idx on public.guests (wedding_id, lower(email));
create table if not exists public.rsvp_questions (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  question text not null, is_required boolean not null default false, sort integer not null default 0);
create table if not exists public.timeline_events (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  start_time time not null, title text not null, description text not null default '', location text, responsible text, created_at timestamptz not null default now());
create table if not exists public.wedding_websites (
  wedding_id uuid primary key references public.weddings (id) on delete cascade,
  template text not null default 'classic', content jsonb not null default '{}'::jsonb, theme jsonb not null default '{}'::jsonb,
  rsvp_enabled boolean not null default true, rsvp_deadline timestamptz, open_party_max integer not null default 1 check (open_party_max between 1 and 10),
  is_published boolean not null default false, updated_at timestamptz not null default now());
create table if not exists public.guestbook_messages (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  author_name text not null, message text not null, is_approved boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.wedding_media (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  path text not null, kind text not null check (kind in ('gallery','guest_photo')), uploader_name text, is_approved boolean not null default true, created_at timestamptz not null default now());
create table if not exists public.qr_passes (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  guest_id uuid not null unique references public.guests (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''), authorized_count integer not null check (authorized_count >= 1),
  checked_in_count integer not null default 0, last_checked_in_at timestamptz, created_at timestamptz not null default now(),
  check (checked_in_count between 0 and authorized_count));
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(), wedding_id uuid not null references public.weddings (id) on delete cascade,
  pass_id uuid not null references public.qr_passes (id) on delete cascade, count integer not null, staff_id uuid, created_at timestamptz not null default now());

do $$ declare t text; gate text; rec record; begin
  for rec in select * from (values
    ('tasks',null),('vendors',null),('vendor_payments',null),('budget_items',null),('guest_groups',null),('guests',null),('rsvp_questions',null),
    ('wedding_websites',null),('seating_tables','seating'),('timeline_events','timeline'),('guestbook_messages','guestbook'),('wedding_media','invitation')) as v(t, gate) loop
    t := rec.t; gate := rec.gate;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%1$s_select" on public.%1$I', t);
    execute format('create policy "%1$s_select" on public.%1$I for select using (public.is_wedding_member(wedding_id, array[''owner'',''partner'',''coordinator'']))', t);
    execute format('drop policy if exists "%1$s_write" on public.%1$I', t);
    execute format('create policy "%1$s_write" on public.%1$I for all using (public.is_couple(wedding_id) and %2$s) with check (public.is_couple(wedding_id) and %2$s)',
                   t, case when gate is null then 'public.wedding_writable(wedding_id)' else format('public.has_feature(wedding_id, %L)', gate) end);
  end loop;
end $$;
drop policy if exists "timeline_coordinator_write" on public.timeline_events;
create policy "timeline_coordinator_write" on public.timeline_events for all
  using (public.is_wedding_member(wedding_id, array['coordinator']) and public.has_feature(wedding_id, 'timeline') and public.has_feature(wedding_id, 'coordinator'))
  with check (public.is_wedding_member(wedding_id, array['coordinator']) and public.has_feature(wedding_id, 'timeline') and public.has_feature(wedding_id, 'coordinator'));

alter table public.qr_passes enable row level security;
alter table public.check_ins enable row level security;
drop policy if exists "qr_passes_select" on public.qr_passes;
create policy "qr_passes_select" on public.qr_passes for select using (public.is_wedding_member(wedding_id, array['owner','partner','coordinator']));
drop policy if exists "check_ins_select" on public.check_ins;
create policy "check_ins_select" on public.check_ins for select using (public.is_wedding_member(wedding_id, array['owner','partner','coordinator']));
-- qr_passes / check_ins are written only by the security-definer functions below.

-- ---------- triggers ----------
create or replace function public.enforce_guest_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lim integer; cur integer; ok boolean;
begin
  select p.guest_limit into lim from public.weddings wd join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = new.wedding_id;
  if lim is not null then
    select count(*) into cur from public.guests where wedding_id = new.wedding_id;
    if cur >= lim then raise exception 'guest_limit_reached:%', lim using errcode = '42501'; end if;
  end if;
  return new;
end; $$;
drop trigger if exists enforce_guest_limit on public.guests;
create trigger enforce_guest_limit before insert on public.guests for each row execute function public.enforce_guest_limit();

create or replace function public.sync_guest_count() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w uuid := coalesce(new.wedding_id, old.wedding_id);
begin
  update public.weddings set guest_count = (select count(*) from public.guests where wedding_id = w), last_activity_at = now() where id = w;
  return null;
end; $$;
drop trigger if exists sync_guest_count on public.guests;
create trigger sync_guest_count after insert or delete on public.guests for each row execute function public.sync_guest_count();

create or replace function public.touch_wedding() returns trigger
language plpgsql security definer set search_path = '' as $$
begin update public.weddings set last_activity_at = now() where id = coalesce(new.wedding_id, old.wedding_id); return null; end; $$;
do $$ declare t text; begin foreach t in array array['tasks','budget_items','vendors','guests','wedding_websites'] loop
  execute format('drop trigger if exists touch_wedding on public.%I', t);
  execute format('create trigger touch_wedding after update on public.%I for each row execute function public.touch_wedding()', t);
end loop; end $$;

create or replace function public.guard_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.is_published and not public.has_feature(new.wedding_id, 'invitation') then raise exception 'feature_not_in_plan:invitation' using errcode = '42501'; end if;
  if new.template in (select slug from public.invitation_templates where is_premium) and not public.has_feature(new.wedding_id, 'premium_templates') then
    raise exception 'feature_not_in_plan:premium_templates' using errcode = '42501'; end if;
  return new;
end; $$;
drop trigger if exists guard_publish on public.wedding_websites;
create trigger guard_publish before insert or update on public.wedding_websites for each row execute function public.guard_publish();

-- ---------- RPC: create workspace (onboarding) ----------
create or replace function public.create_wedding(p_partner_one text, p_partner_two text, p_wedding_date date, p_venue text, p_style text,
  p_guests integer, p_budget numeric, p_plan_id text, p_billing text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wid uuid; base text; v_slug text; n integer := 1; plan public.plans; cname text;
begin
  if uid is null or not public.account_active() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.wedding_members where user_id = uid and role = 'owner') then raise exception 'workspace_exists'; end if;
  if length(trim(coalesce(p_partner_one,''))) < 1 or length(trim(coalesce(p_partner_two,''))) < 1 then raise exception 'names_required'; end if;
  select * into plan from public.plans where id = p_plan_id and is_active;
  if not found then raise exception 'plan_unavailable'; end if;
  if p_billing not in ('monthly','annual') then raise exception 'invalid_billing'; end if;
  cname := trim(p_partner_one) || ' & ' || trim(p_partner_two);
  base := trim(both '-' from lower(regexp_replace(trim(p_partner_one) || '-and-' || trim(p_partner_two), '[^a-zA-Z0-9]+', '-', 'g')));
  if length(base) < 3 then base := 'wedding'; end if;
  v_slug := left(base, 50);
  while exists (select 1 from public.weddings w0 where w0.slug = v_slug) loop n := n + 1; v_slug := left(base, 50) || '-' || n; end loop;
  insert into public.weddings (owner_id, couple_name, partner_one, partner_two, wedding_date, venue, wedding_style, estimated_guests, total_budget, slug)
  values (uid, cname, trim(p_partner_one), trim(p_partner_two), p_wedding_date, nullif(trim(p_venue), ''), p_style, p_guests, greatest(coalesce(p_budget, 0), 0), v_slug) returning id into wid;
  insert into public.wedding_members (wedding_id, user_id, role) values (wid, uid, 'owner');
  insert into public.subscriptions (user_id, wedding_id, plan_id, status, billing_period, trial_ends_at)
  values (uid, wid, plan.id, 'trialing', p_billing, now() + make_interval(days => plan.trial_days))
  on conflict (user_id) do update set wedding_id = excluded.wedding_id;
  insert into public.wedding_websites (wedding_id, content) values (wid, jsonb_build_object('headline', cname, 'story', '', 'dress_code', '', 'gift_info', '', 'map_url', '', 'schedule', '[]'::jsonb, 'entourage', '[]'::jsonb));
  insert into public.tasks (wedding_id, title, category, priority, due_date)
  select wid, t.title, t.cat, t.pri, case when p_wedding_date is null then null else (p_wedding_date - (t.months * 30)) end
  from (values
    ('Set your wedding budget','Planning',12,'high'),('Draft the guest list','Planning',12,'high'),('Book the ceremony and reception venue','Venue',11,'high'),
    ('Hire a wedding coordinator','Planning',10,'medium'),('Book the photographer and videographer','Vendors',10,'high'),('Choose the caterer and menu','Vendors',8,'high'),
    ('Shop for the wedding dress and attire','Attire',8,'medium'),('Book florist','Vendors',7,'medium'),('Book band or DJ','Vendors',7,'medium'),
    ('Create your digital invitation','Invitations',5,'high'),('Send invitations and collect RSVPs','Invitations',4,'high'),('Book hair and makeup','Vendors',4,'medium'),
    ('Plan the honeymoon','Planning',4,'low'),('Arrange guest accommodation and transport','Logistics',3,'medium'),('Finalise the seating plan','Logistics',1,'medium'),
    ('Confirm all vendors and final payments','Vendors',1,'high'),('Prepare the wedding-day timeline','Logistics',1,'high'),('Marriage licence and legal requirements','Legal',3,'high')
  ) as t(title, cat, months, pri);
  insert into public.budget_items (wedding_id, category, name, estimated_cost)
  select wid, c, c, round(coalesce(p_budget, 0) * pct / 100.0, 2) from (values ('Venue',35),('Catering',30),('Photo & Video',10),('Attire',8),('Flowers & Decor',7),('Entertainment',5),('Other',5)) as b(c, pct);
  return wid;
end; $$;
revoke all on function public.create_wedding(text, text, date, text, text, integer, numeric, text, text) from public;
grant execute on function public.create_wedding(text, text, date, text, text, integer, numeric, text, text) to authenticated;

-- ---------- RPC: entitlements, team, subscription ----------
create or replace function public.my_entitlements(p_wedding uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_wedding_member(p_wedding) then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object('plan_id', p.id, 'plan_name', p.name, 'status', s.status, 'billing_period', s.billing_period, 'trial_ends_at', s.trial_ends_at, 'current_period_end', s.current_period_end,
    'guest_limit', p.guest_limit, 'storage_limit_mb', p.storage_limit_mb, 'collaborator_limit', p.collaborator_limit, 'features', to_jsonb(p.feature_keys),
    'writable', public.wedding_writable(p_wedding)) into r
  from public.weddings wd join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = p_wedding;
  return r;
end; $$;
grant execute on function public.my_entitlements(uuid) to authenticated;

create or replace function public.list_wedding_members(p_wedding uuid) returns table (user_id uuid, email text, full_name text, role text)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_wedding_member(p_wedding, array['owner','partner','coordinator']) then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select m.user_id, pr.email, pr.full_name, m.role from public.wedding_members m join public.profiles pr on pr.id = m.user_id where m.wedding_id = p_wedding order by m.created_at;
end; $$;
grant execute on function public.list_wedding_members(uuid) to authenticated;

create or replace function public.add_wedding_member(p_wedding uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid; lim integer; cur integer; maprole text;
begin
  if not public.is_wedding_member(p_wedding, array['owner']) or not public.wedding_writable(p_wedding) then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('partner','coordinator','checkin_staff') then raise exception 'invalid_role'; end if;
  if p_role = 'coordinator' and not public.has_feature(p_wedding, 'coordinator') then raise exception 'feature_not_in_plan:coordinator' using errcode = '42501'; end if;
  if p_role = 'checkin_staff' and not public.has_feature(p_wedding, 'checkin') then raise exception 'feature_not_in_plan:checkin' using errcode = '42501'; end if;
  select id into uid from public.profiles where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'user_not_found'; end if;
  select p.collaborator_limit into lim from public.weddings wd join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = p_wedding;
  select count(*) into cur from public.wedding_members where wedding_id = p_wedding and role <> 'owner';
  if lim is not null and cur >= lim and not exists (select 1 from public.wedding_members where wedding_id = p_wedding and user_id = uid) then raise exception 'collaborator_limit_reached:%', lim using errcode = '42501'; end if;
  insert into public.wedding_members (wedding_id, user_id, role) values (p_wedding, uid, p_role) on conflict (wedding_id, user_id) do update set role = excluded.role where wedding_members.role <> 'owner';
  maprole := case p_role when 'partner' then 'couple_member' else p_role end;
  insert into public.user_roles (user_id, role) values (uid, maprole) on conflict do nothing;
end; $$;
grant execute on function public.add_wedding_member(uuid, text, text) to authenticated;

create or replace function public.remove_wedding_member(p_wedding uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if not public.is_wedding_member(p_wedding, array['owner']) then raise exception 'forbidden' using errcode = '42501'; end if;
  select role into r from public.wedding_members where wedding_id = p_wedding and user_id = p_user;
  if r is null or r = 'owner' then raise exception 'cannot_remove'; end if;
  delete from public.wedding_members where wedding_id = p_wedding and user_id = p_user;
  if not exists (select 1 from public.wedding_members where user_id = p_user and role = r) then
    delete from public.user_roles where user_id = p_user and role = case r when 'partner' then 'couple_member' else r end;
  end if;
end; $$;
grant execute on function public.remove_wedding_member(uuid, uuid) to authenticated;

create or replace function public.cancel_my_subscription() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions set status = 'cancelled', cancelled_at = now() where user_id = auth.uid() and status <> 'cancelled';
end; $$;  -- wedding data is never deleted on cancellation
grant execute on function public.cancel_my_subscription() to authenticated;

-- ---------- PUBLIC (no account) endpoints ----------
create or replace function public.public_wedding(p_slug text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare w public.weddings; ws public.wedding_websites;
begin
  select * into w from public.weddings where slug = p_slug and status = 'active';
  if not found then return null; end if;
  select * into ws from public.wedding_websites where wedding_id = w.id;
  if not found or not ws.is_published or not public.has_feature(w.id, 'invitation') then return null; end if;
  return jsonb_build_object('wedding_id', w.id, 'slug', w.slug, 'couple_name', w.couple_name, 'wedding_date', w.wedding_date, 'venue', w.venue,
    'template', ws.template, 'content', ws.content, 'theme', ws.theme,
    'rsvp_open', ws.rsvp_enabled and public.has_feature(w.id, 'rsvp') and (ws.rsvp_deadline is null or now() <= ws.rsvp_deadline),
    'rsvp_deadline', ws.rsvp_deadline, 'open_party_max', ws.open_party_max,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'required', q.is_required) order by q.sort, q.id), '[]') from public.rsvp_questions q where q.wedding_id = w.id),
    'meals', public.has_feature(w.id, 'meals'), 'guestbook', public.has_feature(w.id, 'guestbook'), 'photos', public.has_feature(w.id, 'photos'),
    'gallery', (select coalesce(jsonb_agg(m.path order by m.created_at), '[]') from public.wedding_media m where m.wedding_id = w.id and m.kind = 'gallery'));
end; $$;
grant execute on function public.public_wedding(text) to anon, authenticated;

create or replace function public.get_my_rsvp(p_slug text, p_guest_token text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare g public.guests; w uuid;
begin
  select id into w from public.weddings where slug = p_slug and status = 'active';
  select * into g from public.guests where wedding_id = w and token = p_guest_token;
  if not found then return null; end if;
  return jsonb_build_object('first_name', g.first_name, 'last_name', g.last_name, 'plus_ones_allowed', g.plus_ones_allowed, 'rsvp_status', g.rsvp_status,
    'attending_count', g.attending_count, 'meal_preference', g.meal_preference, 'dietary', g.dietary, 'rsvp_message', g.rsvp_message,
    'pass_token', (select q.token from public.qr_passes q where q.guest_id = g.id));
end; $$;
grant execute on function public.get_my_rsvp(text, text) to anon, authenticated;

create or replace function public.submit_rsvp(p_slug text, p_guest_token text, p_name text, p_email text, p_status text, p_count integer,
  p_meal text, p_dietary text, p_message text, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w public.weddings; ws public.wedding_websites; g public.guests; pass public.qr_passes; cnt integer; fname text; lname text; parts text[];
begin
  select * into w from public.weddings where slug = p_slug and status = 'active';
  if not found then raise exception 'not_found'; end if;
  select * into ws from public.wedding_websites where wedding_id = w.id;
  if not found or not ws.is_published or not ws.rsvp_enabled or not public.has_feature(w.id, 'rsvp') then raise exception 'rsvp_closed'; end if;
  if ws.rsvp_deadline is not null and now() > ws.rsvp_deadline then raise exception 'rsvp_deadline_passed'; end if;
  if p_status not in ('attending','declined') then raise exception 'invalid_status'; end if;
  if length(coalesce(p_message,'')) > 1000 or length(coalesce(p_dietary,'')) > 300 or length(coalesce(p_meal,'')) > 100 or length(coalesce(p_name,'')) > 120 or length(coalesce(p_email,'')) > 200 then raise exception 'too_long'; end if;
  if coalesce(p_guest_token, '') <> '' then
    select * into g from public.guests where wedding_id = w.id and token = p_guest_token;
    if not found then raise exception 'invalid_link'; end if;
  else
    if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name_required'; end if;
    if coalesce(p_email, '') <> '' then select * into g from public.guests where wedding_id = w.id and lower(email) = lower(trim(p_email)) limit 1; end if;
    if g.id is null then
      parts := regexp_split_to_array(trim(p_name), '\s+');
      fname := parts[1]; lname := coalesce(nullif(array_to_string(parts[2:array_length(parts, 1)], ' '), ''), '');
      insert into public.guests (wedding_id, first_name, last_name, email, plus_ones_allowed, invitation_status)
      values (w.id, fname, lname, nullif(trim(coalesce(p_email, '')), ''), ws.open_party_max - 1, 'sent') returning * into g;
    end if;
  end if;
  cnt := case when p_status = 'attending' then greatest(1, least(coalesce(p_count, 1), 1 + g.plus_ones_allowed)) else 0 end;
  update public.guests set rsvp_status = p_status, attending_count = cnt, rsvp_at = now(),
    meal_preference = case when public.has_feature(w.id, 'meals') then nullif(trim(coalesce(p_meal, '')), '') else meal_preference end,
    dietary = nullif(trim(coalesce(p_dietary, '')), ''), rsvp_message = nullif(trim(coalesce(p_message, '')), ''), rsvp_answers = coalesce(p_answers, '{}'::jsonb)
  where id = g.id returning * into g;
  if p_status = 'attending' and public.has_feature(w.id, 'guest_qr') then
    insert into public.qr_passes (wedding_id, guest_id, authorized_count) values (w.id, g.id, cnt)
    on conflict (guest_id) do update set authorized_count = greatest(excluded.authorized_count, public.qr_passes.checked_in_count, 1)
    returning * into pass;
  end if;
  return jsonb_build_object('guest_token', g.token, 'status', g.rsvp_status, 'count', g.attending_count, 'pass_token', pass.token);
end; $$;
grant execute on function public.submit_rsvp(text, text, text, text, text, integer, text, text, text, jsonb) to anon, authenticated;

create or replace function public.get_guest_pass(p_slug text, p_token text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare r jsonb;
begin
  select jsonb_build_object('couple_name', w.couple_name, 'wedding_date', w.wedding_date, 'venue', w.venue, 'guest_name', trim(g.first_name || ' ' || g.last_name),
    'authorized_count', q.authorized_count, 'token', q.token) into r
  from public.qr_passes q join public.guests g on g.id = q.guest_id join public.weddings w on w.id = q.wedding_id
  where w.slug = p_slug and q.token = p_token and w.status = 'active' and public.has_feature(w.id, 'guest_qr');
  return r;
end; $$;
grant execute on function public.get_guest_pass(text, text) to anon, authenticated;

create or replace function public.list_guestbook(p_slug text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare w uuid;
begin
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'guestbook') then return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('name', author_name, 'message', message, 'at', created_at) order by created_at desc), '[]') from (select * from public.guestbook_messages where wedding_id = w and is_approved order by created_at desc limit 100) m);
end; $$;
grant execute on function public.list_guestbook(text) to anon, authenticated;

create or replace function public.post_guestbook(p_slug text, p_name text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'guestbook') then raise exception 'guestbook_closed'; end if;
  if length(trim(coalesce(p_name,''))) < 1 or length(trim(coalesce(p_message,''))) < 1 or length(p_name) > 80 or length(p_message) > 1000 then raise exception 'invalid_message'; end if;
  insert into public.guestbook_messages (wedding_id, author_name, message) values (w, trim(p_name), trim(p_message));
end; $$;
grant execute on function public.post_guestbook(text, text, text) to anon, authenticated;

create or replace function public.register_guest_photo(p_slug text, p_path text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if split_part(p_path, '/', 1) <> w::text or split_part(p_path, '/', 2) <> 'guest' then raise exception 'invalid_path'; end if;
  insert into public.wedding_media (wedding_id, path, kind, uploader_name) values (w, p_path, 'guest_photo', left(coalesce(p_name, ''), 80));
end; $$;
grant execute on function public.register_guest_photo(text, text, text) to anon, authenticated;

-- ---------- QR check-in (authorised staff only; atomic, duplicate-safe) ----------
create or replace function public.lookup_pass(p_token text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare q public.qr_passes; g public.guests; gname text;
begin
  select * into q from public.qr_passes where token = p_token;
  if not found then return jsonb_build_object('result', 'invalid'); end if;
  if not public.is_wedding_member(q.wedding_id, array['owner','partner','coordinator','checkin_staff']) or not public.has_feature(q.wedding_id, 'checkin') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into g from public.guests where id = q.guest_id;
  select name into gname from public.guest_groups where id = g.group_id;
  return jsonb_build_object('result', 'found', 'guest_name', trim(g.first_name || ' ' || g.last_name), 'group', gname, 'authorized', q.authorized_count,
    'checked_in', q.checked_in_count, 'remaining', q.authorized_count - q.checked_in_count, 'table_id', g.table_id);
end; $$;
grant execute on function public.lookup_pass(text) to authenticated;

create or replace function public.check_in_guest(p_token text, p_count integer default 1) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q public.qr_passes; g public.guests;
begin
  if coalesce(p_count, 0) < 1 then raise exception 'invalid_count'; end if;
  select * into q from public.qr_passes where token = p_token;
  if not found then return jsonb_build_object('result', 'invalid'); end if;
  if not public.is_wedding_member(q.wedding_id, array['owner','partner','coordinator','checkin_staff']) or not public.has_feature(q.wedding_id, 'checkin') then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.qr_passes set checked_in_count = checked_in_count + p_count, last_checked_in_at = now()
  where id = q.id and checked_in_count + p_count <= authorized_count returning * into q;   -- atomic: concurrent scans cannot over-admit
  if not found then
    select * into q from public.qr_passes where token = p_token;
    return jsonb_build_object('result', 'already_checked_in', 'authorized', q.authorized_count, 'checked_in', q.checked_in_count, 'remaining', q.authorized_count - q.checked_in_count);
  end if;
  insert into public.check_ins (wedding_id, pass_id, count, staff_id) values (q.wedding_id, q.id, p_count, auth.uid());
  select * into g from public.guests where id = q.guest_id;
  return jsonb_build_object('result', 'ok', 'guest_name', trim(g.first_name || ' ' || g.last_name), 'authorized', q.authorized_count, 'checked_in', q.checked_in_count, 'remaining', q.authorized_count - q.checked_in_count);
end; $$;
grant execute on function public.check_in_guest(text, integer) to authenticated;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('wedding-media', 'wedding-media', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif']),
  ('wedding-private', 'wedding-private', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = excluded.public;

drop policy if exists "wm_read" on storage.objects;
create policy "wm_read" on storage.objects for select using (bucket_id = 'wedding-media');
drop policy if exists "wm_couple_write" on storage.objects;
create policy "wm_couple_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-media' and public.is_couple(public.try_uuid((storage.foldername(name))[1])) and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'invitation'));
drop policy if exists "wm_guest_photo" on storage.objects;
create policy "wm_guest_photo" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'wedding-media' and (storage.foldername(name))[2] = 'guest' and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'photos'));
drop policy if exists "wm_couple_delete" on storage.objects;
create policy "wm_couple_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'wedding-media' and public.is_couple(public.try_uuid((storage.foldername(name))[1])));
drop policy if exists "wp_member_all" on storage.objects;
create policy "wp_member_all" on storage.objects for all to authenticated
  using (bucket_id = 'wedding-private' and public.is_couple(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'wedding-private' and public.is_couple(public.try_uuid((storage.foldername(name))[1])) and public.wedding_writable(public.try_uuid((storage.foldername(name))[1])));

-- ===== supabase/migrations/005_integrations.sql =====
-- Nuptera · Phase 5 · payments, email queue, abuse limits, storage tracking. Safe to re-run.
-- Functions marked SERVICE-ONLY are executable solely by the service_role key (edge functions / cron),
-- never by browsers. Webhooks are verified in the edge functions BEFORE they call these.

-- ---------- schema additions ----------
alter table public.subscriptions add column if not exists provider text check (provider in ('xendit','stripe','manual'));
alter table public.subscriptions add column if not exists provider_customer_id text;
alter table public.subscriptions add column if not exists provider_subscription_id text;
alter table public.subscriptions add column if not exists grace_until timestamptz;
alter table public.subscriptions add column if not exists trial_notice_sent_at timestamptz;
alter table public.payments add column if not exists plan_id text;
alter table public.payments add column if not exists billing_period text;
alter table public.payments add column if not exists promo_code text;
create unique index if not exists payments_provider_ref_uq on public.payments (provider, provider_ref) where provider_ref is not null;
create sequence if not exists public.invoice_seq;
alter table public.guests add column if not exists last_reminded_at timestamptz;

create table if not exists public.email_queue (
  id uuid primary key default gen_random_uuid(),
  to_email text not null, template text not null, data jsonb not null default '{}'::jsonb,
  user_id uuid, wedding_id uuid,
  status text not null default 'pending' check (status in ('pending','sending','sent','dead')),
  attempts integer not null default 0, last_error text,
  scheduled_for timestamptz not null default now(), locked_at timestamptz,
  created_at timestamptz not null default now(), sent_at timestamptz);
create index if not exists email_queue_due_idx on public.email_queue (status, scheduled_for);
alter table public.email_queue enable row level security;
drop policy if exists "email_queue_admin_select" on public.email_queue;
create policy "email_queue_admin_select" on public.email_queue for select using (public.is_super_admin());

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade,
  wedding_id uuid references public.weddings (id) on delete cascade, type text not null, title text not null, body text not null default '',
  read_at timestamptz, created_at timestamptz not null default now());
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "notifications_own_select" on public.notifications;
create policy "notifications_own_select" on public.notifications for select using (user_id = auth.uid());
drop policy if exists "notifications_own_update" on public.notifications;
create policy "notifications_own_update" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.rate_limits (
  key text not null, window_start timestamptz not null, hits integer not null default 0, primary key (key, window_start));
alter table public.rate_limits enable row level security;   -- no policies: internal only

-- ---------- rate limiting for public endpoints ----------
create or replace function public.client_ip() returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(split_part(coalesce(nullif(nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip', ''),
                                              nullif(current_setting('request.headers', true), '')::json ->> 'x-forwarded-for'), ',', 1), ''), 'unknown');
$$;
create or replace function public.rate_limit(p_key text, p_max integer, p_seconds integer) returns void
language plpgsql security definer set search_path = '' as $$
declare ws timestamptz := to_timestamp(floor(extract(epoch from now()) / p_seconds) * p_seconds); c integer;
begin
  insert into public.rate_limits (key, window_start, hits) values (p_key, ws, 1)
  on conflict (key, window_start) do update set hits = public.rate_limits.hits + 1 returning hits into c;
  if c > p_max then raise exception 'rate_limited' using errcode = 'P0001'; end if;
end; $$;
revoke all on function public.rate_limit(text, integer, integer) from public, anon, authenticated;

-- ---------- email queue helpers ----------
create or replace function public.enqueue_email(p_to text, p_template text, p_data jsonb, p_user uuid default null, p_wedding uuid default null, p_when timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(trim(p_to), '') = '' then return; end if;
  insert into public.email_queue (to_email, template, data, user_id, wedding_id, scheduled_for) values (lower(trim(p_to)), p_template, coalesce(p_data, '{}'), p_user, p_wedding, p_when);
end; $$;
revoke all on function public.enqueue_email(text, text, jsonb, uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.enqueue_email(text, text, jsonb, uuid, uuid, timestamptz) to service_role;   -- SERVICE-ONLY

create or replace function public.claim_emails(p_limit integer default 25) returns setof public.email_queue
language sql security definer set search_path = '' as $$
  with c as (select id from public.email_queue
             where attempts < 5 and scheduled_for <= now() and (status = 'pending' or (status = 'sending' and locked_at < now() - interval '10 minutes'))
             order by created_at limit p_limit for update skip locked)
  update public.email_queue q set status = 'sending', attempts = q.attempts + 1, locked_at = now() from c where q.id = c.id returning q.*;
$$;
create or replace function public.finish_email(p_id uuid, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ok then update public.email_queue set status = 'sent', sent_at = now(), last_error = null where id = p_id;
  else update public.email_queue set status = case when attempts >= 5 then 'dead' else 'pending' end, last_error = left(p_error, 500), scheduled_for = now() + make_interval(mins => attempts * 10) where id = p_id; end if;
end; $$;
revoke all on function public.claim_emails(integer), public.finish_email(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_emails(integer), public.finish_email(uuid, boolean, text) to service_role;   -- SERVICE-ONLY

-- Welcome email when a workspace is created.
create or replace function public.queue_welcome() returns trigger
language plpgsql security definer set search_path = '' as $$
declare e text; n text; c text;
begin
  if new.role <> 'owner' then return new; end if;
  select email, coalesce(nullif(first_name, ''), full_name) into e, n from public.profiles where id = new.user_id;
  select couple_name into c from public.weddings where id = new.wedding_id;
  perform public.enqueue_email(e, 'welcome', jsonb_build_object('name', n, 'couple', c), new.user_id, new.wedding_id);
  return new;
end; $$;
drop trigger if exists queue_welcome on public.wedding_members;
create trigger queue_welcome after insert on public.wedding_members for each row execute function public.queue_welcome();

-- ---------- entitlements: grace period + provider info ----------
create or replace function public.wedding_writable(w uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from public.weddings wd
    join public.profiles pr on pr.id = wd.owner_id and pr.status = 'active'
    join public.subscriptions s on s.user_id = wd.owner_id
    where wd.id = w and wd.status = 'active'
      and (s.status = 'active'
        or (s.status = 'past_due' and coalesce(s.grace_until, now() + interval '1 day') > now())
        or (s.status = 'trialing' and coalesce(s.trial_ends_at, now()) > now())));
$$;

create or replace function public.my_entitlements(p_wedding uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_wedding_member(p_wedding) then raise exception 'forbidden' using errcode = '42501'; end if;
  select jsonb_build_object('plan_id', p.id, 'plan_name', p.name, 'status', s.status, 'billing_period', s.billing_period, 'trial_ends_at', s.trial_ends_at, 'current_period_end', s.current_period_end,
    'grace_until', s.grace_until, 'provider', s.provider, 'discount_percent', s.discount_percent,
    'guest_limit', p.guest_limit, 'storage_limit_mb', p.storage_limit_mb, 'collaborator_limit', p.collaborator_limit, 'features', to_jsonb(p.feature_keys),
    'writable', public.wedding_writable(p_wedding)) into r
  from public.weddings wd join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = p_wedding;
  return r;
end; $$;

create or replace function public.cancel_my_subscription() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.subscriptions where user_id = auth.uid() and provider_subscription_id is not null and status <> 'cancelled') then
    raise exception 'use_cancel_function';   -- provider-billed subscriptions must be cancelled at the provider too
  end if;
  update public.subscriptions set status = 'cancelled', cancelled_at = now() where user_id = auth.uid() and status <> 'cancelled';
end; $$;

-- ---------- promo codes ----------
create or replace function public.validate_promo(p_code text, p_plan text) returns integer
language plpgsql security definer set search_path = '' as $$
declare pct integer;
begin
  if auth.uid() is not null then perform public.rate_limit('promo:' || auth.uid(), 20, 3600); end if;
  select discount_percent into pct from public.promo_codes
  where upper(code) = upper(trim(p_code)) and is_active and (expires_at is null or expires_at > now())
    and (max_redemptions is null or redeemed_count < max_redemptions) and (plan_id is null or plan_id = p_plan);
  return pct;
end; $$;
revoke all on function public.validate_promo(text, text) from public, anon;
grant execute on function public.validate_promo(text, text) to authenticated, service_role;

-- ---------- payments (SERVICE-ONLY) ----------
create or replace function public.apply_payment(p_user uuid, p_plan text, p_billing text, p_amount numeric, p_currency text, p_provider text, p_ref text,
  p_promo text, p_customer text, p_provider_sub text, p_renewal boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid; sid uuid; inv text; pct integer := 0; end_at timestamptz; e text; n text; plan_name text;
begin
  -- idempotent: a payment already marked paid is never applied twice
  update public.payments set status = 'paid', paid_at = now() where provider = p_provider and provider_ref = p_ref and status <> 'paid' returning id into pid;
  if pid is null then
    if exists (select 1 from public.payments where provider = p_provider and provider_ref = p_ref) then return jsonb_build_object('duplicate', true); end if;
    insert into public.payments (user_id, amount, currency, status, provider, provider_ref, paid_at, plan_id, billing_period, promo_code)
    values (p_user, p_amount, p_currency, 'paid', p_provider, p_ref, now(), p_plan, p_billing, p_promo) returning id into pid;
  end if;
  update public.payments set invoice_number = coalesce(invoice_number, 'EA-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_seq')::text, 6, '0')), amount = p_amount
  where id = pid returning invoice_number into inv;

  if p_promo is not null then
    select discount_percent into pct from public.promo_codes where upper(code) = upper(p_promo);
    update public.promo_codes set redeemed_count = redeemed_count + 1 where upper(code) = upper(p_promo) and (max_redemptions is null or redeemed_count < max_redemptions);
  end if;
  select name into plan_name from public.plans where id = p_plan;
  select current_period_end into end_at from public.subscriptions where user_id = p_user;
  end_at := greatest(coalesce(end_at, now()), now()) + case when p_billing = 'annual' then interval '1 year' else interval '1 month' end;

  insert into public.subscriptions (user_id, plan_id, status, billing_period, current_period_end, provider, provider_customer_id, provider_subscription_id, discount_percent)
  values (p_user, p_plan, 'active', p_billing, end_at, p_provider, p_customer, p_provider_sub, coalesce(pct, 0))
  on conflict (user_id) do update set plan_id = excluded.plan_id, status = 'active', billing_period = excluded.billing_period, current_period_end = excluded.current_period_end,
    trial_ends_at = null, cancelled_at = null, grace_until = null, provider = excluded.provider,
    provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
    provider_subscription_id = coalesce(excluded.provider_subscription_id, public.subscriptions.provider_subscription_id),
    discount_percent = case when p_promo is not null then excluded.discount_percent else public.subscriptions.discount_percent end
  returning id into sid;
  update public.payments set subscription_id = sid where id = pid;

  select email, coalesce(nullif(first_name, ''), full_name) into e, n from public.profiles where id = p_user;
  perform public.enqueue_email(e, case when p_renewal then 'subscription_renewal' else 'payment_receipt' end,
    jsonb_build_object('name', n, 'plan', plan_name, 'amount', p_amount, 'currency', p_currency, 'invoice', inv, 'period_end', end_at, 'billing', p_billing), p_user);
  return jsonb_build_object('ok', true, 'invoice', inv);
end; $$;

create or replace function public.apply_payment_failure(p_user uuid, p_provider text, p_ref text, p_amount numeric default 0) returns void
language plpgsql security definer set search_path = '' as $$
declare e text; n text; g timestamptz := now() + interval '7 days'; pn text;
begin
  insert into public.payments (user_id, amount, currency, status, provider, provider_ref) values (p_user, coalesce(p_amount, 0), 'PHP', 'failed', p_provider, p_ref)
  on conflict (provider, provider_ref) where provider_ref is not null do update set status = 'failed' where public.payments.status <> 'paid';
  update public.subscriptions set status = 'past_due', grace_until = coalesce(grace_until, g) where user_id = p_user and status in ('active', 'past_due');
  select email, coalesce(nullif(first_name, ''), full_name) into e, n from public.profiles where id = p_user;
  perform public.enqueue_email(e, 'payment_failed', jsonb_build_object('name', n, 'grace_until', g), p_user);
end; $$;

create or replace function public.provider_cancelled(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  update public.subscriptions set status = 'cancelled', cancelled_at = now() where user_id = p_user and status <> 'cancelled';
$$;
revoke all on function public.apply_payment(uuid, text, text, numeric, text, text, text, text, text, text, boolean), public.apply_payment_failure(uuid, text, text, numeric), public.provider_cancelled(uuid) from public, anon, authenticated;
grant execute on function public.apply_payment(uuid, text, text, numeric, text, text, text, text, text, text, boolean), public.apply_payment_failure(uuid, text, text, numeric), public.provider_cancelled(uuid) to service_role;   -- SERVICE-ONLY

-- ---------- lifecycle / cron jobs (SERVICE-ONLY) ----------
create or replace function public.process_subscription_lifecycle() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; trial_notices integer := 0; trials_expired integer := 0; past_due integer := 0; expired integer := 0;
begin
  for r in update public.subscriptions s set trial_notice_sent_at = now() where status = 'trialing' and trial_ends_at between now() and now() + interval '3 days' and trial_notice_sent_at is null returning s.user_id, s.trial_ends_at loop
    perform public.enqueue_email((select email from public.profiles where id = r.user_id), 'trial_ending', jsonb_build_object('ends', r.trial_ends_at), r.user_id); trial_notices := trial_notices + 1;
  end loop;
  for r in update public.subscriptions set status = 'expired' where status = 'trialing' and trial_ends_at <= now() returning user_id loop
    perform public.enqueue_email((select email from public.profiles where id = r.user_id), 'trial_expired', '{}', r.user_id); trials_expired := trials_expired + 1;
  end loop;
  for r in update public.subscriptions set status = 'past_due', grace_until = coalesce(grace_until, now() + interval '7 days') where status = 'active' and current_period_end < now() - interval '1 day' returning user_id, grace_until loop
    perform public.enqueue_email((select email from public.profiles where id = r.user_id), 'payment_failed', jsonb_build_object('grace_until', r.grace_until), r.user_id); past_due := past_due + 1;
  end loop;
  for r in update public.subscriptions set status = 'expired' where status = 'past_due' and grace_until < now() returning user_id loop
    perform public.enqueue_email((select email from public.profiles where id = r.user_id), 'subscription_expired', '{}', r.user_id); expired := expired + 1;
  end loop;
  delete from public.rate_limits where window_start < now() - interval '2 days';
  return jsonb_build_object('trial_notices', trial_notices, 'trials_expired', trials_expired, 'past_due', past_due, 'expired', expired);
end; $$;

create or replace function public.queue_rsvp_reminders() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r record;
begin
  for r in select g.id, g.email, g.first_name, g.token, w.slug, w.couple_name, w.id as wid, ws.rsvp_deadline
           from public.guests g join public.weddings w on w.id = g.wedding_id join public.wedding_websites ws on ws.wedding_id = w.id
           where g.email is not null and g.invitation_status = 'sent' and g.rsvp_status = 'pending'
             and (g.last_reminded_at is null or g.last_reminded_at < now() - interval '7 days')
             and ws.is_published and ws.rsvp_enabled and (ws.rsvp_deadline is null or (ws.rsvp_deadline > now() and ws.rsvp_deadline < now() + interval '14 days'))
             and public.has_feature(w.id, 'reminders') and public.has_feature(w.id, 'rsvp')
           limit 500 loop
    perform public.enqueue_email(r.email, 'rsvp_reminder', jsonb_build_object('guest', r.first_name, 'couple', r.couple_name, 'slug', r.slug, 'token', r.token, 'deadline', r.rsvp_deadline), null, r.wid);
    update public.guests set last_reminded_at = now() where id = r.id; n := n + 1;
  end loop;
  return n;
end; $$;

-- Xendit has no auto-recurring here: renewal invoices are created 3 days before the period ends.
create or replace function public.renewals_due() returns table (user_id uuid, plan_id text, billing_period text, amount numeric, email text, name text)
language sql security definer stable set search_path = '' as $$
  select s.user_id, s.plan_id, s.billing_period,
         round((case when s.billing_period = 'annual' then p.annual_price else p.monthly_price end) * (1 - s.discount_percent / 100.0), 2),
         pr.email, coalesce(nullif(pr.first_name, ''), pr.full_name)
  from public.subscriptions s join public.plans p on p.id = s.plan_id join public.profiles pr on pr.id = s.user_id
  where s.provider = 'xendit' and s.status in ('active', 'past_due') and s.current_period_end between now() - interval '2 days' and now() + interval '3 days'
    and not exists (select 1 from public.payments x where x.user_id = s.user_id and x.provider = 'xendit' and x.status = 'pending' and x.created_at > now() - interval '5 days');
$$;

create or replace function public.recalc_storage(p_wedding uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.weddings w set storage_bytes = coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o
    where o.bucket_id in ('wedding-media', 'wedding-private') and (storage.foldername(o.name))[1] = w.id::text), 0)
  where p_wedding is null or w.id = p_wedding;
end; $$;
revoke all on function public.process_subscription_lifecycle(), public.queue_rsvp_reminders(), public.renewals_due(), public.recalc_storage(uuid) from public, anon, authenticated;
grant execute on function public.process_subscription_lifecycle(), public.queue_rsvp_reminders(), public.renewals_due(), public.recalc_storage(uuid) to service_role;   -- SERVICE-ONLY

create or replace function public.refresh_my_storage(p_wedding uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_couple(p_wedding) then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public.rate_limit('storage:' || auth.uid(), 120, 3600);
  perform public.recalc_storage(p_wedding);
end; $$;
grant execute on function public.refresh_my_storage(uuid) to authenticated;

create or replace function public.storage_within_limit(w uuid) returns boolean
language sql security definer stable set search_path = '' as $$
  select coalesce((select p.storage_limit_mb is null or wd.storage_bytes < p.storage_limit_mb::bigint * 1048576
    from public.weddings wd join public.subscriptions s on s.user_id = wd.owner_id join public.plans p on p.id = s.plan_id where wd.id = w), false);
$$;
grant execute on function public.storage_within_limit(uuid) to anon, authenticated;

drop policy if exists "wm_couple_write" on storage.objects;
create policy "wm_couple_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-media' and public.is_couple(public.try_uuid((storage.foldername(name))[1])) and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'invitation') and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));
drop policy if exists "wm_guest_photo" on storage.objects;
create policy "wm_guest_photo" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'wedding-media' and (storage.foldername(name))[2] = 'guest' and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'photos') and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));
drop policy if exists "wp_member_all" on storage.objects;
create policy "wp_member_all" on storage.objects for all to authenticated
  using (bucket_id = 'wedding-private' and public.is_couple(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'wedding-private' and public.is_couple(public.try_uuid((storage.foldername(name))[1])) and public.wedding_writable(public.try_uuid((storage.foldername(name))[1])) and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));

-- ---------- invitations by email ----------
create or replace function public.queue_invitations(p_wedding uuid, p_only_unsent boolean default true) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer := 0; r record; w public.weddings;
begin
  if not public.is_couple(p_wedding) or not public.has_feature(p_wedding, 'invitation') then raise exception 'feature_not_in_plan:invitation' using errcode = '42501'; end if;
  if not exists (select 1 from public.wedding_websites where wedding_id = p_wedding and is_published) then raise exception 'not_published'; end if;
  perform public.rate_limit('invite:' || p_wedding, 5000, 86400);
  select * into w from public.weddings where id = p_wedding;
  for r in select * from public.guests where wedding_id = p_wedding and email is not null and (not p_only_unsent or invitation_status = 'not_sent') loop
    perform public.enqueue_email(r.email, 'invitation_sent', jsonb_build_object('guest', r.first_name, 'couple', w.couple_name, 'date', w.wedding_date, 'venue', w.venue, 'slug', w.slug, 'token', r.token), null, p_wedding);
    update public.guests set invitation_status = 'sent' where id = r.id; n := n + 1;
  end loop;
  return n;
end; $$;
grant execute on function public.queue_invitations(uuid, boolean) to authenticated;

-- ---------- public endpoints: add rate limits, emails, notifications ----------
create or replace function public.submit_rsvp(p_slug text, p_guest_token text, p_name text, p_email text, p_status text, p_count integer,
  p_meal text, p_dietary text, p_message text, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare w public.weddings; ws public.wedding_websites; g public.guests; pass public.qr_passes; cnt integer; fname text; lname text; parts text[];
begin
  perform public.rate_limit('rsvp:' || public.client_ip() || ':' || left(coalesce(p_slug, ''), 60), 30, 3600);
  select * into w from public.weddings where slug = p_slug and status = 'active';
  if not found then raise exception 'not_found'; end if;
  select * into ws from public.wedding_websites where wedding_id = w.id;
  if not found or not ws.is_published or not ws.rsvp_enabled or not public.has_feature(w.id, 'rsvp') then raise exception 'rsvp_closed'; end if;
  if ws.rsvp_deadline is not null and now() > ws.rsvp_deadline then raise exception 'rsvp_deadline_passed'; end if;
  if p_status not in ('attending','declined') then raise exception 'invalid_status'; end if;
  if length(coalesce(p_message,'')) > 1000 or length(coalesce(p_dietary,'')) > 300 or length(coalesce(p_meal,'')) > 100 or length(coalesce(p_name,'')) > 120 or length(coalesce(p_email,'')) > 200 then raise exception 'too_long'; end if;
  if coalesce(p_guest_token, '') <> '' then
    select * into g from public.guests where wedding_id = w.id and token = p_guest_token;
    if not found then raise exception 'invalid_link'; end if;
  else
    if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'name_required'; end if;
    if coalesce(p_email, '') <> '' then select * into g from public.guests where wedding_id = w.id and lower(email) = lower(trim(p_email)) limit 1; end if;
    if g.id is null then
      perform public.rate_limit('rsvp_open:' || w.id, 60, 3600);   -- caps how fast strangers can add guests to one wedding
      parts := regexp_split_to_array(trim(p_name), '\s+');
      fname := parts[1]; lname := coalesce(nullif(array_to_string(parts[2:array_length(parts, 1)], ' '), ''), '');
      insert into public.guests (wedding_id, first_name, last_name, email, plus_ones_allowed, invitation_status)
      values (w.id, fname, lname, nullif(trim(coalesce(p_email, '')), ''), ws.open_party_max - 1, 'sent') returning * into g;
    end if;
  end if;
  cnt := case when p_status = 'attending' then greatest(1, least(coalesce(p_count, 1), 1 + g.plus_ones_allowed)) else 0 end;
  update public.guests set rsvp_status = p_status, attending_count = cnt, rsvp_at = now(),
    meal_preference = case when public.has_feature(w.id, 'meals') then nullif(trim(coalesce(p_meal, '')), '') else meal_preference end,
    dietary = nullif(trim(coalesce(p_dietary, '')), ''), rsvp_message = nullif(trim(coalesce(p_message, '')), ''), rsvp_answers = coalesce(p_answers, '{}'::jsonb)
  where id = g.id returning * into g;
  if p_status = 'attending' and public.has_feature(w.id, 'guest_qr') then
    insert into public.qr_passes (wedding_id, guest_id, authorized_count) values (w.id, g.id, cnt)
    on conflict (guest_id) do update set authorized_count = greatest(excluded.authorized_count, public.qr_passes.checked_in_count, 1) returning * into pass;
  end if;
  if g.email is not null then
    perform public.enqueue_email(g.email, 'rsvp_confirmation', jsonb_build_object('guest', g.first_name, 'couple', w.couple_name, 'status', g.rsvp_status, 'count', g.attending_count, 'date', w.wedding_date, 'venue', w.venue, 'slug', w.slug, 'token', g.token), null, w.id);
    if pass.token is not null then perform public.enqueue_email(g.email, 'guest_qr_pass', jsonb_build_object('guest', g.first_name, 'couple', w.couple_name, 'slug', w.slug, 'pass_token', pass.token, 'count', cnt), null, w.id); end if;
  end if;
  insert into public.notifications (user_id, wedding_id, type, title, body)
  select m.user_id, w.id, 'rsvp', trim(g.first_name || ' ' || g.last_name) || case when g.rsvp_status = 'attending' then ' will attend (' || g.attending_count || ')' else ' declined' end, coalesce(g.rsvp_message, '')
  from public.wedding_members m where m.wedding_id = w.id and m.role in ('owner', 'partner');
  return jsonb_build_object('guest_token', g.token, 'status', g.rsvp_status, 'count', g.attending_count, 'pass_token', pass.token);
end; $$;

create or replace function public.post_guestbook(p_slug text, p_name text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  perform public.rate_limit('gb:' || public.client_ip() || ':' || left(coalesce(p_slug, ''), 60), 10, 3600);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'guestbook') then raise exception 'guestbook_closed'; end if;
  if length(trim(coalesce(p_name,''))) < 1 or length(trim(coalesce(p_message,''))) < 1 or length(p_name) > 80 or length(p_message) > 1000 then raise exception 'invalid_message'; end if;
  insert into public.guestbook_messages (wedding_id, author_name, message) values (w, trim(p_name), trim(p_message));
end; $$;

create or replace function public.register_guest_photo(p_slug text, p_path text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare w uuid;
begin
  perform public.rate_limit('ph:' || public.client_ip() || ':' || left(coalesce(p_slug, ''), 60), 30, 3600);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if split_part(p_path, '/', 1) <> w::text or split_part(p_path, '/', 2) <> 'guest' then raise exception 'invalid_path'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'wedding-media' and name = p_path) then raise exception 'invalid_path'; end if;   -- must reference a real upload
  insert into public.wedding_media (wedding_id, path, kind, uploader_name) values (w, p_path, 'guest_photo', left(coalesce(p_name, ''), 80));
end; $$;

-- ---------- check-in: event-wide totals ----------
create or replace function public.lookup_pass(p_token text) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare q public.qr_passes; g public.guests; gname text; ta integer; tc integer;
begin
  select * into q from public.qr_passes where token = p_token;
  if not found then return jsonb_build_object('result', 'invalid'); end if;
  if not public.is_wedding_member(q.wedding_id, array['owner','partner','coordinator','checkin_staff']) or not public.has_feature(q.wedding_id, 'checkin') then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into g from public.guests where id = q.guest_id;
  select name into gname from public.guest_groups where id = g.group_id;
  select coalesce(sum(authorized_count), 0), coalesce(sum(checked_in_count), 0) into ta, tc from public.qr_passes where wedding_id = q.wedding_id;
  return jsonb_build_object('result', 'found', 'guest_name', trim(g.first_name || ' ' || g.last_name), 'group', gname, 'authorized', q.authorized_count,
    'checked_in', q.checked_in_count, 'remaining', q.authorized_count - q.checked_in_count, 'table_id', g.table_id, 'event_expected', ta, 'event_arrived', tc);
end; $$;

-- Browser-callable RPCs: signed-in users only (each also re-checks membership inside).
revoke all on function public.refresh_my_storage(uuid), public.queue_invitations(uuid, boolean) from public, anon;
grant execute on function public.refresh_my_storage(uuid), public.queue_invitations(uuid, boolean) to authenticated;
revoke all on function public.storage_within_limit(uuid) from public;
grant execute on function public.storage_within_limit(uuid) to anon, authenticated;

-- ===== supabase/migrations/006_fix_create_wedding.sql =====
-- Nuptera · fix: create_wedding failed with 'column reference "slug" is ambiguous'.
-- Run once if you already ran 004 before this fix. Safe to re-run.
create or replace function public.create_wedding(p_partner_one text, p_partner_two text, p_wedding_date date, p_venue text, p_style text,
  p_guests integer, p_budget numeric, p_plan_id text, p_billing text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wid uuid; base text; v_slug text; n integer := 1; plan public.plans; cname text;
begin
  if uid is null or not public.account_active() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.wedding_members where user_id = uid and role = 'owner') then raise exception 'workspace_exists'; end if;
  if length(trim(coalesce(p_partner_one,''))) < 1 or length(trim(coalesce(p_partner_two,''))) < 1 then raise exception 'names_required'; end if;
  select * into plan from public.plans where id = p_plan_id and is_active;
  if not found then raise exception 'plan_unavailable'; end if;
  if p_billing not in ('monthly','annual') then raise exception 'invalid_billing'; end if;
  cname := trim(p_partner_one) || ' & ' || trim(p_partner_two);
  base := trim(both '-' from lower(regexp_replace(trim(p_partner_one) || '-and-' || trim(p_partner_two), '[^a-zA-Z0-9]+', '-', 'g')));
  if length(base) < 3 then base := 'wedding'; end if;
  v_slug := left(base, 50);
  while exists (select 1 from public.weddings w0 where w0.slug = v_slug) loop n := n + 1; v_slug := left(base, 50) || '-' || n; end loop;
  insert into public.weddings (owner_id, couple_name, partner_one, partner_two, wedding_date, venue, wedding_style, estimated_guests, total_budget, slug)
  values (uid, cname, trim(p_partner_one), trim(p_partner_two), p_wedding_date, nullif(trim(p_venue), ''), p_style, p_guests, greatest(coalesce(p_budget, 0), 0), v_slug) returning id into wid;
  insert into public.wedding_members (wedding_id, user_id, role) values (wid, uid, 'owner');
  insert into public.subscriptions (user_id, wedding_id, plan_id, status, billing_period, trial_ends_at)
  values (uid, wid, plan.id, 'trialing', p_billing, now() + make_interval(days => plan.trial_days))
  on conflict (user_id) do update set wedding_id = excluded.wedding_id;
  insert into public.wedding_websites (wedding_id, content) values (wid, jsonb_build_object('headline', cname, 'story', '', 'dress_code', '', 'gift_info', '', 'map_url', '', 'schedule', '[]'::jsonb, 'entourage', '[]'::jsonb));
  insert into public.tasks (wedding_id, title, category, priority, due_date)
  select wid, t.title, t.cat, t.pri, case when p_wedding_date is null then null else (p_wedding_date - (t.months * 30)) end
  from (values
    ('Set your wedding budget','Planning',12,'high'),('Draft the guest list','Planning',12,'high'),('Book the ceremony and reception venue','Venue',11,'high'),
    ('Hire a wedding coordinator','Planning',10,'medium'),('Book the photographer and videographer','Vendors',10,'high'),('Choose the caterer and menu','Vendors',8,'high'),
    ('Shop for the wedding dress and attire','Attire',8,'medium'),('Book florist','Vendors',7,'medium'),('Book band or DJ','Vendors',7,'medium'),
    ('Create your digital invitation','Invitations',5,'high'),('Send invitations and collect RSVPs','Invitations',4,'high'),('Book hair and makeup','Vendors',4,'medium'),
    ('Plan the honeymoon','Planning',4,'low'),('Arrange guest accommodation and transport','Logistics',3,'medium'),('Finalise the seating plan','Logistics',1,'medium'),
    ('Confirm all vendors and final payments','Vendors',1,'high'),('Prepare the wedding-day timeline','Logistics',1,'high'),('Marriage licence and legal requirements','Legal',3,'high')
  ) as t(title, cat, months, pri);
  insert into public.budget_items (wedding_id, category, name, estimated_cost)
  select wid, c, c, round(coalesce(p_budget, 0) * pct / 100.0, 2) from (values ('Venue',35),('Catering',30),('Photo & Video',10),('Attire',8),('Flowers & Decor',7),('Entertainment',5),('Other',5)) as b(c, pct);
  return wid;
end; $$;
revoke all on function public.create_wedding(text, text, date, text, text, integer, numeric, text, text) from public;
grant execute on function public.create_wedding(text, text, date, text, text, integer, numeric, text, text) to authenticated;

-- ===== supabase/migrations/007_background_music.sql =====
-- Nuptera · 007 · background music for invitations.
-- A separate PUBLIC bucket that accepts audio only. Only the wedding's couple (on a plan with the
-- "invitation" feature, and within their storage limit) can upload or delete; guests cannot upload here.
-- Safe to re-run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('wedding-audio', 'wedding-audio', true, 15728640,
   array['audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/webm'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = excluded.public;

drop policy if exists "wa_read" on storage.objects;
create policy "wa_read" on storage.objects for select using (bucket_id = 'wedding-audio');

drop policy if exists "wa_couple_write" on storage.objects;
create policy "wa_couple_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-audio'
    and public.is_couple(public.try_uuid((storage.foldername(name))[1]))
    and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'invitation')
    and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));

drop policy if exists "wa_couple_delete" on storage.objects;
create policy "wa_couple_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'wedding-audio' and public.is_couple(public.try_uuid((storage.foldername(name))[1])));

-- Count audio toward the wedding's storage usage (replaces the 005 version; grants are kept).
create or replace function public.recalc_storage(p_wedding uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.weddings w set storage_bytes = coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o
    where o.bucket_id in ('wedding-media', 'wedding-private', 'wedding-audio') and (storage.foldername(o.name))[1] = w.id::text), 0)
  where p_wedding is null or w.id = p_wedding;
end; $$;

-- ===== supabase/migrations/008_rename_nuptera.sql =====
-- Nuptera · 008 · the product was renamed from EverAfter to Nuptera.
-- Updates the stored site name and clears the placeholder support address, only if you have not changed them. Safe to re-run.
update public.platform_settings set value = '"Nuptera"', updated_at = now()
  where key = 'site_name' and value = '"EverAfter"'::jsonb;
update public.platform_settings set value = '""'::jsonb, updated_at = now()
  where key = 'support_email' and value = '"hello@everafter.app"'::jsonb;

-- ===== supabase/migrations/009_ai_foundation.sql =====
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

-- ===== supabase/migrations/010_ai_automations.sql =====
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

-- ===== supabase/migrations/011_ai_admin.sql =====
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

-- ===== supabase/migrations/012_ai_semantic_memory.sql =====
-- Nuptera semantic memory: find the saved notes that matter for a question, not just the newest ones.
-- Uses pgvector. Embeddings (384 numbers per note) are produced inside Supabase Edge Functions by the built-in gte-small model,
-- so the text of a couple's notes is not sent to any extra company for this.
-- Supabase stays the source of truth: ai_memory holds the notes; this table is only a search index and can be rebuilt at any time.
-- Safe to re-run. Requires the "vector" extension (available on Supabase; this enables it in the extensions schema).

create extension if not exists vector with schema extensions;

-- ---------- search index (never readable from the browser) ----------
create table if not exists public.ai_memory_embeddings (
  memory_id uuid primary key references public.ai_memory (id) on delete cascade,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  embedding extensions.vector(384) not null,
  model text not null check (char_length(model) between 1 and 80),
  content_hash text not null,                    -- md5 of the note text this embedding was made from; a changed note is re-embedded
  updated_at timestamptz not null default now()
);
create index if not exists ai_mem_emb_wedding_idx on public.ai_memory_embeddings (wedding_id);
-- A couple has at most a few hundred notes, so searches filter by wedding and compare exactly. That keeps results exact and
-- keeps one wedding's search from ever touching another's rows. (An approximate index would only help at far larger sizes.)

alter table public.ai_memory_embeddings enable row level security;          -- no policies: nobody but the service role can read or write it
revoke all on public.ai_memory_embeddings from anon, authenticated;

-- ---------- which notes still need an embedding (new or edited) ----------
create or replace function public.ai_memories_to_embed(p_wedding uuid default null, p_limit integer default 50)
returns table (id uuid, wedding_id uuid, content text, content_hash text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.wedding_id, m.content, md5(m.content)
  from public.ai_memory m left join public.ai_memory_embeddings e on e.memory_id = m.id
  where (p_wedding is null or m.wedding_id = p_wedding) and (e.memory_id is null or e.content_hash <> md5(m.content))
  order by m.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;
revoke all on function public.ai_memories_to_embed(uuid, integer) from public, anon, authenticated;
grant execute on function public.ai_memories_to_embed(uuid, integer) to service_role;

-- ---------- store one embedding. The wedding comes from the note itself, never from the caller; stale text is rejected ----------
create or replace function public.ai_store_embedding(p_memory uuid, p_embedding extensions.vector, p_model text, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m public.ai_memory;
begin
  select * into m from public.ai_memory where id = p_memory;
  if not found then return false; end if;                                  -- note was deleted meanwhile
  if md5(m.content) <> p_hash then return false; end if;                   -- note was edited meanwhile: the next pass embeds the new text
  insert into public.ai_memory_embeddings (memory_id, wedding_id, embedding, model, content_hash, updated_at)
    values (m.id, m.wedding_id, p_embedding, left(p_model, 80), p_hash, now())
    on conflict (memory_id) do update set embedding = excluded.embedding, model = excluded.model, content_hash = excluded.content_hash, updated_at = now();
  return true;
end $$;
revoke all on function public.ai_store_embedding(uuid, extensions.vector, text, text) from public, anon, authenticated;
grant execute on function public.ai_store_embedding(uuid, extensions.vector, text, text) to service_role;

-- ---------- the notes of ONE wedding that are closest in meaning to a question ----------
create or replace function public.ai_match_memories(p_wedding uuid, p_query extensions.vector, p_k integer default 6)
returns table (id uuid, kind text, content text, source text, similarity double precision, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.kind, m.content, m.source, (1 - (e.embedding operator(extensions.<=>) p_query))::double precision, m.created_at
  from public.ai_memory_embeddings e join public.ai_memory m on m.id = e.memory_id
  where e.wedding_id = p_wedding and m.wedding_id = p_wedding
  order by e.embedding operator(extensions.<=>) p_query
  limit greatest(1, least(coalesce(p_k, 6), 20));
$$;
revoke all on function public.ai_match_memories(uuid, extensions.vector, integer) from public, anon, authenticated;
grant execute on function public.ai_match_memories(uuid, extensions.vector, integer) to service_role;

-- ===== supabase/migrations/013_ai_admin_series.sql =====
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

-- ===== supabase/migrations/014_guest_upload_slots.sql =====
-- 014: guest photo uploads go through short-lived, rate-limited "upload slots".
--
-- Before: the photo bucket accepted an anonymous upload to <wedding id>/guest/<anything> whenever the plan had photo sharing and
-- storage was under the limit. Anyone who knew a wedding id (it is in the public invitation data) could script uploads and fill
-- a couple's storage quota with junk.
--
-- Now a guest must first ask for a slot (request_guest_photo_upload). That call is rate-limited per visitor address and per
-- wedding, refuses when photo sharing is off, storage is full or the wedding already holds its maximum number of guest photos,
-- and returns ONE file name that is valid for 15 minutes. The storage rule only accepts an upload whose name is an open slot, and
-- register_guest_photo consumes the slot, so a slot can never be used twice and a file can never be uploaded without one.

create table if not exists public.guest_upload_slots (
  path       text primary key,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at    timestamptz
);
create index if not exists guest_upload_slots_wedding_idx on public.guest_upload_slots (wedding_id, created_at desc);
alter table public.guest_upload_slots enable row level security;
revoke all on public.guest_upload_slots from public, anon, authenticated;       -- reachable only through the functions below

-- Hands out one upload slot. Limits: 10 per visitor address per hour, 200 per wedding per day, 300 guest photos per wedding.
create or replace function public.request_guest_photo_upload(p_slug text) returns text
language plpgsql security definer set search_path = '' as $$
declare w uuid; p text;
begin
  perform public.rate_limit('phs:' || public.client_ip(), 10, 3600);
  perform public.rate_limit('phw:' || left(coalesce(p_slug, ''), 60), 200, 86400);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if not public.storage_within_limit(w) then raise exception 'photos_closed'; end if;
  delete from public.guest_upload_slots where wedding_id = w and expires_at < now() - interval '1 day';   -- tidy up as we go
  if (select count(*) from public.wedding_media where wedding_id = w and kind = 'guest_photo')
   + (select count(*) from public.guest_upload_slots where wedding_id = w and used_at is null and expires_at > now()) >= 300
  then raise exception 'photos_full'; end if;
  p := w::text || '/guest/' || gen_random_uuid()::text || '.jpg';
  insert into public.guest_upload_slots (path, wedding_id) values (p, w);
  return p;
end; $$;
revoke all on function public.request_guest_photo_upload(text) from public;
grant execute on function public.request_guest_photo_upload(text) to anon, authenticated;

-- Used by the storage rule below: is this exact file name an open (unused, unexpired) slot?
create or replace function public.guest_slot_open(p_name text) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.guest_upload_slots where path = p_name and used_at is null and expires_at > now());
$$;
revoke all on function public.guest_slot_open(text) from public;
grant execute on function public.guest_slot_open(text) to anon, authenticated;

-- Storage rule: guests may add a file only under an open slot. The old open rule is removed.
drop policy if exists "wm_guest_photo" on storage.objects;
create policy "wm_guest_photo" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'wedding-media' and (storage.foldername(name))[2] = 'guest' and public.guest_slot_open(name)
              and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'photos')
              and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));

-- Registering the photo consumes the slot, so it can be used once.
create or replace function public.register_guest_photo(p_slug text, p_path text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare w uuid; s public.guest_upload_slots;
begin
  perform public.rate_limit('ph:' || public.client_ip() || ':' || left(coalesce(p_slug, ''), 60), 30, 3600);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if split_part(p_path, '/', 1) <> w::text or split_part(p_path, '/', 2) <> 'guest' then raise exception 'invalid_path'; end if;
  select * into s from public.guest_upload_slots where path = p_path and wedding_id = w for update;
  if not found or s.used_at is not null or s.expires_at < now() then raise exception 'invalid_path'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'wedding-media' and name = p_path) then raise exception 'invalid_path'; end if;   -- must reference a real upload
  update public.guest_upload_slots set used_at = now() where path = p_path;
  insert into public.wedding_media (wedding_id, path, kind, uploader_name) values (w, p_path, 'guest_photo', left(coalesce(p_name, ''), 80));
end; $$;

-- ===== supabase/migrations/015_guest_upload_captcha.sql =====
-- 015: the guest photo slot can only be requested through the guest-photo-slot Edge Function, which checks the
-- Cloudflare Turnstile CAPTCHA first. Before this, a script could call request_guest_photo_upload straight from the browser
-- and skip any widget on the page. Now only the service role can run it, so the CAPTCHA cannot be skipped.
-- The function receives the visitor's address from the Edge Function (from the request headers), because a call from the
-- Edge Function carries the function's own headers, not the guest's.

drop function if exists public.request_guest_photo_upload(text);

create or replace function public.request_guest_photo_upload(p_slug text, p_ip text) returns text
language plpgsql security definer set search_path = '' as $$
declare w uuid; p text;
begin
  perform public.rate_limit('phs:' || coalesce(nullif(left(trim(coalesce(p_ip, '')), 64), ''), 'unknown'), 10, 3600);
  perform public.rate_limit('phw:' || left(coalesce(p_slug, ''), 60), 200, 86400);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if not public.storage_within_limit(w) then raise exception 'photos_closed'; end if;
  delete from public.guest_upload_slots where wedding_id = w and expires_at < now() - interval '1 day';
  if (select count(*) from public.wedding_media where wedding_id = w and kind = 'guest_photo')
   + (select count(*) from public.guest_upload_slots where wedding_id = w and used_at is null and expires_at > now()) >= 300
  then raise exception 'photos_full'; end if;
  p := w::text || '/guest/' || gen_random_uuid()::text || '.jpg';
  insert into public.guest_upload_slots (path, wedding_id) values (p, w);
  return p;
end; $$;
revoke all on function public.request_guest_photo_upload(text, text) from public, anon, authenticated;
grant execute on function public.request_guest_photo_upload(text, text) to service_role;

-- ===== supabase/migrations/016_admin_users_inquiries.sql =====
-- 016: two things the admin area was missing.
--  (1) admin_users(): EVERY account on the platform with its roles (the Clients page lists couple owners only).
--  (2) contact_inquiries: messages from the public Contact page. Visitors cannot read or write the table; they go through the
--      contact-inquiry Edge Function (CAPTCHA, rate limit) which calls submit_inquiry (service role only). Only a super admin
--      can read, update or delete them, and every admin change is written to the activity log.

-- ---------- all users ----------
create or replace function public.admin_users()
returns table (user_id uuid, email text, full_name text, status text, roles text[], registered_at timestamptz, last_sign_in_at timestamptz,
               email_confirmed boolean, weddings integer, plan_id text, sub_status text)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, p.full_name, coalesce(p.status, 'active'),
         coalesce((select array_agg(r.role::text order by r.role) from public.user_roles r where r.user_id = u.id), '{}'::text[]),
         u.created_at, u.last_sign_in_at, (u.email_confirmed_at is not null),
         (select count(*)::integer from public.weddings w where w.owner_id = u.id),
         s.plan_id, s.status
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join lateral (select * from public.subscriptions x where x.user_id = u.id order by x.created_at desc limit 1) s on true
  order by u.created_at desc;
end; $$;
revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;

-- ---------- inquiries ----------
create table if not exists public.contact_inquiries (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 120),
  email       text not null check (char_length(email) between 3 and 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  topic       text not null default 'general' check (topic in ('general', 'sales', 'support', 'billing', 'partnership', 'feedback')),
  message     text not null check (char_length(message) between 1 and 4000),
  status      text not null default 'new' check (status in ('new', 'read', 'replied', 'archived')),
  admin_notes text check (admin_notes is null or char_length(admin_notes) <= 4000),
  created_at  timestamptz not null default now()
);
create index if not exists contact_inquiries_status_idx on public.contact_inquiries (status, created_at desc);
alter table public.contact_inquiries enable row level security;
revoke all on public.contact_inquiries from public, anon;
grant select, update, delete on public.contact_inquiries to authenticated;       -- RLS below limits this to super admins
drop policy if exists "inquiries_admin_all" on public.contact_inquiries;
create policy "inquiries_admin_all" on public.contact_inquiries for all using (public.is_super_admin()) with check (public.is_super_admin());
drop trigger if exists admin_audit on public.contact_inquiries;
create trigger admin_audit after insert or update or delete on public.contact_inquiries for each row execute function public.log_admin_change();

-- Called only by the contact-inquiry Edge Function. Limits: 5 per visitor address per hour, 300 in total per day.
-- Sending the same message again from the same email within a day just returns the first one.
create or replace function public.submit_inquiry(p_name text, p_email text, p_topic text, p_message text, p_ip text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare n text := trim(coalesce(p_name, '')); e text := lower(trim(coalesce(p_email, ''))); m text := trim(coalesce(p_message, '')); tp text := coalesce(nullif(trim(p_topic), ''), 'general'); id uuid;
begin
  perform public.rate_limit('inq:' || coalesce(nullif(left(trim(coalesce(p_ip, '')), 64), ''), 'unknown'), 5, 3600);
  perform public.rate_limit('inq:all', 300, 86400);
  if char_length(n) not between 1 and 120 or char_length(m) not between 1 and 4000 or char_length(e) not between 3 and 254
     or e !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or tp not in ('general', 'sales', 'support', 'billing', 'partnership', 'feedback')
  then raise exception 'invalid_inquiry'; end if;
  select c.id into id from public.contact_inquiries c where c.email = e and c.message = m and c.created_at > now() - interval '1 day' limit 1;
  if id is not null then return id; end if;
  insert into public.contact_inquiries (name, email, topic, message) values (n, e, tp, m) returning contact_inquiries.id into id;
  return id;
end; $$;
revoke all on function public.submit_inquiry(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.submit_inquiry(text, text, text, text, text) to service_role;

-- ===== supabase/migrations/017_admin_attention.sql =====
-- 017: one small report for the admin dashboard and sidebar badges: what needs a human right now.
-- Counts only (no personal data). Super admin only, checked inside the function.
create or replace function public.admin_attention() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'new_inquiries',  (select count(*) from public.contact_inquiries where status = 'new'),
    'open_tickets',   (select count(*) from public.support_tickets where status in ('open', 'pending')),
    'past_due',       (select count(*) from public.subscriptions where status = 'past_due'),
    'trials_ending',  (select count(*) from public.subscriptions where status = 'trialing' and trial_ends_at between now() and now() + interval '7 days'),
    'unverified',     (select count(*) from auth.users where email_confirmed_at is null and created_at < now() - interval '2 days')
  );
end; $$;
revoke all on function public.admin_attention() from public, anon;
grant execute on function public.admin_attention() to authenticated;

-- ===== supabase/migrations/018_checklist.sql =====
-- Nuptera · 018 · a fuller wedding checklist, and a way to add it to existing weddings.
-- Run after 017. Safe to re-run.
--
--  * tasks.source_key identifies a recommended task, so the same one is never added twice, even if the couple renames it.
--  * checklist_template() is the recommended list (81 tasks). Each has a category, priority, a tip, and how many days before
--    the wedding it is due (a negative number means after the wedding).
--  * seed_checklist(wedding) adds the tasks a wedding does not have yet. Only the server calls it.
--  * add_recommended_tasks(wedding) is what the Checklist page's button calls; couple members only, and only while the wedding
--    is writable (same rule as every other write).
--  * create_wedding now uses the same list, so new weddings start with the full checklist.
--  Dates: if a task's ideal date has already passed (a short engagement), it is moved to the next week or two rather than
--  being created overdue, but never after the wedding day.

alter table public.tasks add column if not exists source_key text;
create unique index if not exists tasks_wedding_source_key on public.tasks (wedding_id, source_key) where source_key is not null;

create or replace function public.checklist_template()
returns table (source_key text, title text, category text, priority text, days_before integer, notes text)
language sql immutable set search_path = '' as $$
  select * from (values
  ('set-budget', 'Set your wedding budget', 'Planning', 'high', 365, 'Agree a total and who is contributing before you book anything. Your Budget page starts from this number.'),
  ('priorities', 'Agree your top three priorities (food, photos, venue, music...)', 'Planning', 'medium', 360, 'Spend more on what matters most to you and less on the rest.'),
  ('date-choose', 'Choose a date range and check it with the people who must be there', 'Planning', 'high', 360, 'Check parents, sponsors and the wedding party. Consider the rainy and typhoon season (roughly June to November in the Philippines).'),
  ('guest-draft', 'Draft the guest list', 'Guests', 'high', 350, 'List family, friends and colleagues separately. The guest count drives the venue, food and budget.'),
  ('style', 'Decide your wedding style and colour palette', 'Planning', 'medium', 330, 'Formal or relaxed, indoor or outdoor, colours and mood. It guides every later choice.'),
  ('ceremony-type', 'Decide the ceremony type and check its requirements', 'Ceremony', 'high', 330, 'Church, civil, garden or beach. Churches often need booking many months ahead and may require seminars and documents.'),
  ('coordinator', 'Hire a wedding coordinator', 'Planning', 'medium', 320, 'Interview two or three. Ask what is included on the day and what is extra.'),
  ('venue-shortlist', 'Shortlist and visit ceremony and reception venues', 'Venue', 'high', 320, 'Ask about capacity, hours, parking, power, rain plan and what is included.'),
  ('venue-book', 'Book the ceremony and reception venue', 'Venue', 'high', 300, 'Get it in writing: date, hours, capacity, what is included, overtime fees, cancellation and refund terms. Pay the deposit.'),
  ('photographer', 'Book the photographer and videographer', 'Vendors', 'high', 300, 'Look at full wedding albums, not just highlights. Confirm hours, number of shooters, delivery time and copyright.'),
  ('entourage', 'Choose your wedding party and entourage', 'Ceremony', 'medium', 300, 'Maid of honour, best man, bridesmaids, groomsmen and, if you follow the custom, principal sponsors (ninong and ninang). Ask them early.'),
  ('officiant', 'Book the officiant, priest or solemnizing officer', 'Ceremony', 'high', 270, 'Confirm their availability for your date and any preparation they require.'),
  ('caterer', 'Choose the caterer and menu', 'Vendors', 'high', 270, 'Ask for a tasting, price per head, service staff, and how they handle dietary needs.'),
  ('attire-shop', 'Shop for the wedding dress and attire', 'Attire', 'medium', 270, 'Made-to-order outfits can take several months including fittings, so start early.'),
  ('honeymoon-plan', 'Plan the honeymoon', 'Honeymoon', 'low', 240, 'Pick destination and dates, and check passport and visa rules before you book.'),
  ('passports', 'Check passports and plan your name change', 'Legal', 'medium', 240, 'Check passport validity for your honeymoon. If either of you will change your name, list the documents to update afterwards.'),
  ('website', 'Start your wedding website and invitation draft', 'Invitations', 'medium', 240, 'Add your story, photos, schedule and dress code. You can keep it unpublished until you are ready.'),
  ('save-dates', 'Send save-the-dates', 'Invitations', 'medium', 180, 'Especially important for guests who travel or must take leave.'),
  ('florist', 'Book the florist and decor stylist', 'Vendors', 'medium', 210, 'Share your palette and photos of what you like. Ask what can be reused between ceremony and reception.'),
  ('music', 'Book the band, DJ or musicians', 'Vendors', 'medium', 210, 'Hear them live or watch a full video. Confirm set length, equipment and power needs.'),
  ('honeymoon-book', 'Book honeymoon flights and stays', 'Honeymoon', 'low', 150, 'Book after your wedding date is confirmed. Check cancellation terms.'),
  ('accommodation', 'Arrange guest accommodation and transport', 'Logistics', 'medium', 180, 'Reserve a room block for out-of-town guests and book your own wedding-night room.'),
  ('requirements', 'Check marriage requirements with your local civil registrar', 'Legal', 'high', 180, 'Requirements differ by place and by ceremony type. Ask what documents, seminars and waiting periods apply so nothing surprises you.'),
  ('attire-order', 'Order the wedding dress and the grooms attire', 'Attire', 'high', 180, 'Confirm the delivery date and schedule the fittings.'),
  ('host', 'Book the emcee or host', 'Vendors', 'medium', 180, 'Brief them on names, pronunciations and the programme later.'),
  ('documents', 'Gather your documents', 'Legal', 'high', 150, 'In the Philippines the civil registrar typically asks for a PSA birth certificate and a CENOMAR for each of you, plus valid IDs. Confirm the current list with your registrar.'),
  ('guest-contacts', 'Finalise the guest list and collect contact details', 'Guests', 'high', 150, 'Get phone numbers or emails so your invitation and RSVP link can reach everyone.'),
  ('invitation-create', 'Create your digital invitation', 'Invitations', 'high', 150, 'Choose a template, add your details, schedule, map and dress code, then preview it on a phone.'),
  ('party-outfits', 'Choose outfits for the wedding party and entourage', 'Attire', 'medium', 150, 'Share the palette, sizes and a delivery deadline with each person.'),
  ('hmu', 'Book hair and makeup', 'Beauty', 'medium', 150, 'Book a trial. Confirm how many people they can do and how long it takes.'),
  ('seminars', 'Attend the required pre-marriage seminars', 'Legal', 'high', 120, 'In the Philippines the civil registrar requires pre-marriage counselling and family-planning seminars, and many churches have their own. Ask for the certificates.'),
  ('rings', 'Buy the wedding rings', 'Attire', 'high', 120, 'Get sizes measured and allow time for engraving or resizing.'),
  ('menu-tasting', 'Attend the catering tasting and confirm the menu', 'Vendors', 'high', 120, 'Taste every course you plan to serve and agree the final menu in writing.'),
  ('prenup', 'Schedule a pre-wedding photo or video shoot', 'Vendors', 'low', 120, 'Useful for your invitation, slideshow and entrance video.'),
  ('cake', 'Order the wedding cake and desserts', 'Vendors', 'low', 120, 'Confirm flavours, size, delivery and setup, and whether the venue charges a cake-cutting fee.'),
  ('transport', 'Book wedding cars and guest transport', 'Logistics', 'medium', 120, 'Confirm pick-up times, routes and the number of seats.'),
  ('invitation-polish', 'Add ceremony, reception, map and dress code to your invitation', 'Invitations', 'medium', 105, 'Add the venue maps, the wedding-day schedule and a dress code so guests know what to wear.'),
  ('licence', 'Apply for the marriage licence', 'Legal', 'high', 90, 'In the Philippines you apply at the civil registrar where either of you lives. It is posted for 10 days and is valid for 120 days after it is issued, so apply early enough that it is still valid on your wedding day. Confirm the current rules locally.'),
  ('invitation-send', 'Send invitations and collect RSVPs', 'Invitations', 'high', 90, 'Publish your invitation and send the link and QR code. Ask for replies by a set date, ideally 4 to 6 weeks before the wedding.'),
  ('rsvp-setup', 'Set the RSVP deadline and your meal and dietary questions', 'Invitations', 'medium', 90, 'Ask about meal choice, dietary needs and the number of people in each party.'),
  ('ceremony-meet', 'Meet the officiant to plan the ceremony', 'Ceremony', 'medium', 90, 'Agree the order of service, readings, music and who does what.'),
  ('souvenirs', 'Order souvenirs and giveaways', 'Logistics', 'low', 90, 'Order with a buffer; custom items can take weeks.'),
  ('fitting-1', 'First attire fittings', 'Attire', 'medium', 90, 'Bring the shoes and undergarments you will wear.'),
  ('licence-collect', 'Collect the marriage licence and give copies to your officiant or church', 'Legal', 'high', 60, 'Check the name, date and validity window. Keep the original somewhere safe.'),
  ('accessories', 'Buy shoes, veil and accessories', 'Attire', 'low', 60, 'Break in the shoes before the day.'),
  ('hmu-trial', 'Do the hair and makeup trial', 'Beauty', 'medium', 60, 'Take a photo in daylight and bring reference pictures.'),
  ('ceremony-plan', 'Choose readings, songs and vows, and assign roles', 'Ceremony', 'medium', 60, 'Decide who reads, who carries the rings and who signs as witnesses.'),
  ('programme', 'Plan the reception programme', 'Reception', 'medium', 45, 'Entrances, toasts, first dance, cake cutting and send-off, with the time each takes.'),
  ('avp', 'Prepare the slideshow or video and your music playlist', 'Reception', 'low', 45, 'Test the files on the venues equipment, not only your laptop.'),
  ('rsvp-reminders', 'Send RSVP reminders to guests who have not replied', 'Guests', 'high', 35, 'Use the guest list to see who is pending.'),
  ('timeline', 'Prepare the wedding-day timeline', 'Logistics', 'high', 30, 'From hair and makeup to the send-off, with times and names. Use the Wedding Day Timeline page.'),
  ('weather-plan', 'Make a rain or heat plan for outdoor parts', 'Logistics', 'medium', 30, 'Tents, umbrellas, fans and an indoor backup.'),
  ('vows', 'Write your vows', 'Ceremony', 'medium', 30, 'Keep them short and read them aloud once.'),
  ('toasts', 'Choose who gives toasts and tell them the time limit', 'Reception', 'low', 30, 'Ask them early and give them a time limit.'),
  ('dietary', 'Send dietary needs and kids meals to the caterer', 'Vendors', 'medium', 30, 'Use your RSVP answers to give exact numbers.'),
  ('rsvp-chase', 'Call or message guests who still have not replied', 'Guests', 'medium', 28, 'Ask a family member to help with their side.'),
  ('headcount', 'Confirm the final headcount with the venue and caterer', 'Guests', 'high', 21, 'Most venues and caterers need a final number two to three weeks ahead.'),
  ('seating', 'Finalise the seating plan', 'Guests', 'medium', 14, 'Use the Seating Plan page and keep special requests in mind.'),
  ('vendors-confirm', 'Confirm every vendors arrival time, address and contact number', 'Vendors', 'high', 14, 'Send each vendor the timeline and the name of one person to call.'),
  ('share-timeline', 'Share the timeline with your wedding party and coordinator', 'Logistics', 'high', 14, 'Everyone should know where to be and when.'),
  ('brief-host', 'Give the emcee the programme and pronunciations', 'Reception', 'medium', 14, 'Include names, titles and the order of events.'),
  ('fitting-final', 'Final fittings and collect your attire', 'Attire', 'high', 14, 'Check every piece fits while you sit, walk and dance.'),
  ('transport-confirm', 'Confirm transport, parking and directions for guests', 'Logistics', 'medium', 14, 'Share the address and a map on your invitation.'),
  ('grooming', 'Schedule haircut, nails and skin care for the week before', 'Beauty', 'low', 14, 'Avoid trying anything new close to the day.'),
  ('seating-print', 'Print the seating chart, table numbers and place cards', 'Logistics', 'medium', 10, 'Check spelling of every name.'),
  ('honeymoon-pack', 'Pack for the honeymoon and check your travel documents', 'Honeymoon', 'medium', 7, 'Passports, visas, tickets, insurance, bookings and a little local currency.'),
  ('final-payments', 'Pay vendor balances and prepare envelopes for tips', 'Vendors', 'high', 7, 'Label each envelope and name who hands it over.'),
  ('gifts-person', 'Choose someone to look after gifts, envelopes and belongings', 'Wedding day', 'medium', 7, 'Someone trustworthy who is not in the wedding party.'),
  ('checkin-brief', 'Brief your check-in helpers and test the QR scanner', 'Wedding day', 'medium', 7, 'If you use QR passes, try a few before the day.'),
  ('emergency-kit', 'Pack a wedding-day emergency kit', 'Wedding day', 'low', 5, 'Safety pins, sewing kit, pain relief, plasters, tissues, snacks, water and an umbrella.'),
  ('rehearsal', 'Hold the ceremony rehearsal with the entourage', 'Ceremony', 'high', 2, 'Walk through the order, timing and who stands where.'),
  ('day-bag', 'Give the rings, vows, licence and IDs to the best man or coordinator', 'Wedding day', 'high', 2, 'Keep them together in one labelled bag.'),
  ('day-before', 'Relax: eat well, rest and keep your phone free for vendors', 'Wedding day', 'low', 1, 'Have one person take vendor calls on the day.'),
  ('returns', 'Return rented items and collect decor and gifts', 'After the wedding', 'medium', -1, 'Assign someone so it is not left to you.'),
  ('balances', 'Settle any remaining vendor balances', 'After the wedding', 'medium', -7, 'Keep receipts. Mark them paid in the Budget and Vendors pages.'),
  ('memories', 'Share photos and collect your guests memories', 'After the wedding', 'low', -7, 'Invite guests to upload photos on your Memories page.'),
  ('thanks', 'Send thank-you messages to guests and vendors', 'After the wedding', 'medium', -14, 'Reply to every gift and message within a few weeks.'),
  ('preserve', 'Clean and preserve the gown, attire and bouquet', 'After the wedding', 'low', -14, 'Do it soon; stains set.'),
  ('certificate', 'Request copies of your marriage certificate', 'Legal', 'high', -45, 'In the Philippines the marriage is registered with the civil registrar and copies come from the PSA. Order several: you will need them for name and records changes.'),
  ('name-change', 'Update your name on IDs, passport, bank and records', 'Legal', 'low', -60, 'Only if either of you is changing your name.'),
  ('review', 'Review your final budget and leave vendor reviews', 'After the wedding', 'low', -30, 'Note what you would do differently for friends planning their own wedding.')
  ) as v(source_key, title, category, priority, days_before, notes);
$$;
revoke all on function public.checklist_template() from public, anon, authenticated;

create or replace function public.seed_checklist(p_wedding uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare d date; n integer;
begin
  select w.wedding_date into d from public.weddings w where w.id = p_wedding;
  if not found then return 0; end if;
  with ins as (
    insert into public.tasks (wedding_id, title, category, priority, due_date, notes, source_key)
    select p_wedding, t.title, t.category, t.priority,
      case when d is null then null
           when d - t.days_before >= current_date then d - t.days_before
           else least(d, current_date + case t.priority when 'high' then 7 when 'medium' then 14 else 21 end) end,
      t.notes, t.source_key
    from public.checklist_template() t
    on conflict (wedding_id, source_key) where source_key is not null do nothing
    returning 1)
  select count(*) into n from ins;
  return n;
end; $$;
revoke all on function public.seed_checklist(uuid) from public, anon, authenticated;

create or replace function public.add_recommended_tasks(p_wedding uuid) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_couple(p_wedding) then raise exception 'forbidden' using errcode = '42501'; end if;
  if not public.wedding_writable(p_wedding) then raise exception 'read_only' using errcode = '42501'; end if;
  return public.seed_checklist(p_wedding);
end; $$;
revoke all on function public.add_recommended_tasks(uuid) from public, anon;
grant execute on function public.add_recommended_tasks(uuid) to authenticated;

-- Tell the original 18 tasks apart from the couple's own, so pressing the button later does not duplicate them.
-- Only the earliest task with each original title is keyed, and only if it has no key yet and the wedding does not already have that key.
create or replace function public.checklist_backfill_keys() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with orig(title, source_key) as (values
    ('Set your wedding budget','set-budget'),('Draft the guest list','guest-draft'),('Book the ceremony and reception venue','venue-book'),
    ('Hire a wedding coordinator','coordinator'),('Book the photographer and videographer','photographer'),('Choose the caterer and menu','caterer'),
    ('Shop for the wedding dress and attire','attire-shop'),('Book florist','florist'),('Book band or DJ','music'),
    ('Create your digital invitation','invitation-create'),('Send invitations and collect RSVPs','invitation-send'),('Book hair and makeup','hmu'),
    ('Plan the honeymoon','honeymoon-plan'),('Arrange guest accommodation and transport','accommodation'),('Finalise the seating plan','seating'),
    ('Confirm all vendors and final payments','vendors-confirm'),('Prepare the wedding-day timeline','timeline'),('Marriage licence and legal requirements','requirements')),
  ranked as (
    select t.id, o.source_key, row_number() over (partition by t.wedding_id, o.source_key order by t.created_at, t.id) as rn
    from public.tasks t join orig o on o.title = t.title where t.source_key is null),
  upd as (
    update public.tasks t set source_key = r.source_key from ranked r
    where t.id = r.id and r.rn = 1
      and not exists (select 1 from public.tasks x where x.wedding_id = t.wedding_id and x.source_key = r.source_key)
    returning 1)
  select count(*) into n from upd;
  return n;
end; $$;
revoke all on function public.checklist_backfill_keys() from public, anon, authenticated;
select public.checklist_backfill_keys();

-- create_wedding: identical to 006 except the checklist now comes from seed_checklist().
create or replace function public.create_wedding(p_partner_one text, p_partner_two text, p_wedding_date date, p_venue text, p_style text,
  p_guests integer, p_budget numeric, p_plan_id text, p_billing text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); wid uuid; base text; v_slug text; n integer := 1; plan public.plans; cname text;
begin
  if uid is null or not public.account_active() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if exists (select 1 from public.wedding_members where user_id = uid and role = 'owner') then raise exception 'workspace_exists'; end if;
  if length(trim(coalesce(p_partner_one,''))) < 1 or length(trim(coalesce(p_partner_two,''))) < 1 then raise exception 'names_required'; end if;
  select * into plan from public.plans where id = p_plan_id and is_active;
  if not found then raise exception 'plan_unavailable'; end if;
  if p_billing not in ('monthly','annual') then raise exception 'invalid_billing'; end if;
  cname := trim(p_partner_one) || ' & ' || trim(p_partner_two);
  base := trim(both '-' from lower(regexp_replace(trim(p_partner_one) || '-and-' || trim(p_partner_two), '[^a-zA-Z0-9]+', '-', 'g')));
  if length(base) < 3 then base := 'wedding'; end if;
  v_slug := left(base, 50);
  while exists (select 1 from public.weddings w0 where w0.slug = v_slug) loop n := n + 1; v_slug := left(base, 50) || '-' || n; end loop;
  insert into public.weddings (owner_id, couple_name, partner_one, partner_two, wedding_date, venue, wedding_style, estimated_guests, total_budget, slug)
  values (uid, cname, trim(p_partner_one), trim(p_partner_two), p_wedding_date, nullif(trim(p_venue), ''), p_style, p_guests, greatest(coalesce(p_budget, 0), 0), v_slug) returning id into wid;
  insert into public.wedding_members (wedding_id, user_id, role) values (wid, uid, 'owner');
  insert into public.subscriptions (user_id, wedding_id, plan_id, status, billing_period, trial_ends_at)
  values (uid, wid, plan.id, 'trialing', p_billing, now() + make_interval(days => plan.trial_days))
  on conflict (user_id) do update set wedding_id = excluded.wedding_id;
  insert into public.wedding_websites (wedding_id, content) values (wid, jsonb_build_object('headline', cname, 'story', '', 'dress_code', '', 'gift_info', '', 'map_url', '', 'schedule', '[]'::jsonb, 'entourage', '[]'::jsonb));
  perform public.seed_checklist(wid);
  insert into public.budget_items (wedding_id, category, name, estimated_cost)
  select wid, c, c, round(coalesce(p_budget, 0) * pct / 100.0, 2) from (values ('Venue',35),('Catering',30),('Photo & Video',10),('Attire',8),('Flowers & Decor',7),('Entertainment',5),('Other',5)) as b(c, pct);
  return wid;
end; $$;
revoke all on function public.create_wedding(text, text, date, text, text, integer, numeric, text, text) from public;
grant execute on function public.create_wedding(text, text, date, text, text, integer, numeric, text, text) to authenticated;

-- ===== supabase/migrations/019_ai_model_names.sql =====
-- Nuptera · 019 · allow OpenRouter model names.
-- OpenRouter names look like "anthropic/claude-sonnet-5.6" (vendor/model); the old check rejected the "/".
-- Run after 018. Safe to re-run.
alter table public.ai_agents drop constraint if exists ai_agents_model_format;
alter table public.ai_agents add constraint ai_agents_model_format check (model is null or model ~ '^[A-Za-z0-9._:/-]{1,100}$');

-- The seeded default was an Anthropic-direct name. Point it at the OpenRouter equivalent, but only if nobody has changed it.
update public.platform_settings set value = '"anthropic/claude-sonnet-5.6"'::jsonb
where key = 'ai_default_model' and value = '"claude-sonnet-5-6"'::jsonb;

-- ===== supabase/migrations/020_rename_assistants.sql =====
-- Nuptera · 020 · friendlier display names for two AI assistants.
-- NIA becomes Nora and Budget becomes Penny. The internal ids ('nia', 'budget') do not change, so saved conversations,
-- settings, caps and usage history keep working. Only rows that still carry the original seeded name are renamed.
-- Run after 019. Safe to re-run.
update public.ai_agents set name = 'Nora'  where id = 'nia'    and name = 'NIA';
update public.ai_agents set name = 'Penny' where id = 'budget' and name = 'Budget';

-- ===== supabase/migrations/021_admin_wedding_detail.sql =====
-- Nuptera · 021 · one wedding's details for the admin "Weddings" page.
-- Returns the wedding, its owner and team, subscription, website settings and TOTALS for guests, checklist, budget,
-- vendors, timeline, seating and guestbook. It returns no guest names, contact details, RSVP messages, vendor names,
-- notes or message text: a super admin can monitor a wedding without reading the couple's private content.
-- Super admin only, checked inside the function. Run after 020. Safe to re-run.
create or replace function public.admin_wedding_detail(p_wedding uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare w public.weddings;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into w from public.weddings where id = p_wedding;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'wedding', to_jsonb(w),
    'owner', (select jsonb_build_object('id', p.id, 'name', p.full_name, 'email', p.email) from public.profiles p where p.id = w.owner_id),
    'subscription', (select jsonb_build_object('plan_id', s.plan_id, 'status', s.status, 'billing_period', s.billing_period, 'trial_ends_at', s.trial_ends_at,
                                               'current_period_end', s.current_period_end, 'cancelled_at', s.cancelled_at, 'discount_percent', s.discount_percent)
                     from public.subscriptions s where s.user_id = w.owner_id),
    'website', (select jsonb_build_object('template', ws.template, 'rsvp_enabled', ws.rsvp_enabled, 'rsvp_deadline', ws.rsvp_deadline, 'is_published', ws.is_published, 'updated_at', ws.updated_at)
                from public.wedding_websites ws where ws.wedding_id = w.id),
    'team', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'name', p.full_name, 'email', p.email, 'joined', m.created_at) order by m.created_at)
                      from public.wedding_members m left join public.profiles p on p.id = m.user_id where m.wedding_id = w.id), '[]'::jsonb),
    'guests', (select jsonb_build_object(
                 'total', count(*),
                 'invited', count(*) filter (where g.invitation_status = 'sent'),
                 'attending', count(*) filter (where g.rsvp_status = 'attending'),
                 'declined', count(*) filter (where g.rsvp_status = 'declined'),
                 'pending', count(*) filter (where g.rsvp_status = 'pending'),
                 'headcount', coalesce(sum(g.attending_count) filter (where g.rsvp_status = 'attending'), 0))
               from public.guests g where g.wedding_id = w.id),
    'tasks', (select jsonb_build_object(
                'total', count(*),
                'done', count(*) filter (where t.status = 'done'),
                'in_progress', count(*) filter (where t.status = 'in_progress'),
                'overdue', count(*) filter (where t.status <> 'done' and t.due_date < current_date))
              from public.tasks t where t.wedding_id = w.id),
    'budget', (select jsonb_build_object(
                 'total_budget', w.total_budget,
                 'items', count(*),
                 'estimated', coalesce(sum(b.estimated_cost), 0),
                 'actual', coalesce(sum(b.actual_cost), 0),
                 'paid', coalesce(sum(b.paid_amount), 0))
               from public.budget_items b where b.wedding_id = w.id),
    'vendors', (select jsonb_build_object(
                  'total', count(*),
                  'booked', count(*) filter (where v.booking_status in ('booked', 'confirmed')))
                from public.vendors v where v.wedding_id = w.id),
    'timeline_events', (select count(*) from public.timeline_events e where e.wedding_id = w.id),
    'seating_tables',  (select count(*) from public.seating_tables s where s.wedding_id = w.id),
    'guestbook_messages', (select count(*) from public.guestbook_messages gm where gm.wedding_id = w.id)
  );
end; $$;
revoke all on function public.admin_wedding_detail(uuid) from public, anon;
grant execute on function public.admin_wedding_detail(uuid) to authenticated;

-- ===== supabase/migrations/022_schema_check.sql =====
-- Nuptera · 022 · lets the Super Admin page "System check" see which database updates have been applied.
-- The app keeps a list of objects each migration creates; this function only answers "which of these exist?".
-- It reads the catalog by name and changes nothing. Safe to re-run.

create or replace function public.admin_schema_check(p_probes text[])
returns text[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_out text[] := '{}';
  p text; v_kind text; v_name text;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(array_length(p_probes, 1), 0) > 200 then raise exception 'too many probes' using errcode = '22023'; end if;
  foreach p in array coalesce(p_probes, '{}') loop
    v_kind := split_part(p, ':', 1);
    v_name := split_part(p, ':', 2);
    if v_name !~ '^[a-z_][a-z0-9_]*$' then continue; end if;
    if v_kind = 'table' and to_regclass('public.' || v_name) is not null then
      v_out := v_out || p;
    elsif v_kind = 'fn' and exists (
      select 1 from pg_catalog.pg_proc x join pg_catalog.pg_namespace n on n.oid = x.pronamespace
      where n.nspname = 'public' and x.proname = v_name) then
      v_out := v_out || p;
    elsif v_kind = 'ext' and exists (select 1 from pg_catalog.pg_extension e where e.extname = v_name) then
      v_out := v_out || p;
    end if;
  end loop;
  return v_out;
end $$;

revoke all on function public.admin_schema_check(text[]) from public, anon;
grant execute on function public.admin_schema_check(text[]) to authenticated;
