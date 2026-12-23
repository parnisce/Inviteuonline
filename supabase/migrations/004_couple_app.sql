-- EverAfter · Phase 4 · tenant-isolated couple app. Safe to re-run.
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
