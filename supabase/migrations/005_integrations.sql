-- EverAfter · Phase 5 · payments, email queue, abuse limits, storage tracking. Safe to re-run.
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
