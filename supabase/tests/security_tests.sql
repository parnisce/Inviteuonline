-- EverAfter security & billing tests. Run in the Supabase SQL Editor AFTER migrations 001–005 (staging/dev project, not production).
-- Everything happens inside one transaction that ROLLS BACK, so no data is left behind.
-- Any failure aborts with "TEST FAILED: ..."; success ends with the row "ALL SECURITY TESTS PASSED".
begin;
create schema ea_test;
grant usage on schema ea_test to public;
create table ea_test.ctx (k text primary key, v text);
grant all on ea_test.ctx to public;
create function ea_test.v(key text) returns text language sql stable as $$ select v from ea_test.ctx where k = key $$;
create function ea_test.expect_error(q text, pat text) returns void language plpgsql as $$
begin
  begin execute q;
  exception when others then
    if sqlerrm ~* pat then return; end if;
    raise exception 'TEST FAILED: unexpected error "%" from: %', sqlerrm, q;
  end;
  raise exception 'TEST FAILED: expected an error matching /%/ but it succeeded: %', pat, q;
end $$;
create function ea_test.expect_count(q text, n integer) returns void language plpgsql as $$
declare c integer;
begin execute 'select count(*) from (' || q || ') s' into c;
  if c <> n then raise exception 'TEST FAILED: expected % row(s), got %: %', n, c, q; end if; end $$;
-- "hidden" = either permission denied or zero rows
create function ea_test.expect_hidden(q text) returns void language plpgsql as $$
declare c integer;
begin
  begin execute 'select count(*) from (' || q || ') s' into c;
  exception when insufficient_privilege then return; end;
  if c <> 0 then raise exception 'TEST FAILED: expected no visible rows, got %: %', c, q; end if;
end $$;
create function ea_test.assert(cond boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'TEST FAILED: %', msg; end if; end $$;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at) values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ea-test-a@example.test', '', now()),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ea-test-b@example.test', '', now());
select ea_test.assert((select count(*) from public.user_roles where role = 'couple_owner' and user_id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222')) = 2, 'signup trigger must give new users only couple_owner');
select ea_test.assert(not exists (select 1 from public.user_roles where role = 'super_admin' and user_id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222')), 'new users must never be super_admin');

-- ===== A and B each create a workspace =====
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;
insert into ea_test.ctx select 'wA', public.create_wedding('Ann', 'Ben', current_date + 200, 'Test Venue', 'Garden', 80, 500000, 'basic', 'monthly')::text;
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
set local role authenticated;
insert into ea_test.ctx select 'wB', public.create_wedding('Cara', 'Dan', current_date + 300, 'Other Venue', 'Modern', 60, 300000, 'basic', 'monthly')::text;
reset role;
insert into ea_test.ctx select 'slugA', slug from public.weddings where id = ea_test.v('wA')::uuid;
insert into public.guests (wedding_id, first_name, last_name, email, plus_ones_allowed) values (ea_test.v('wA')::uuid, 'Secret', 'Guest', 'secret@example.test', 1);

-- ===== TENANT ISOLATION: B must not see or touch A's data =====
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
set local role authenticated;
select ea_test.expect_count(format('select 1 from public.weddings where id = %L', ea_test.v('wA')), 0);
select ea_test.expect_count(format('select 1 from public.guests where wedding_id = %L', ea_test.v('wA')), 0);
select ea_test.expect_count(format('select 1 from public.tasks where wedding_id = %L', ea_test.v('wA')), 0);
select ea_test.expect_count(format('select 1 from public.budget_items where wedding_id = %L', ea_test.v('wA')), 0);
select ea_test.expect_count(format('select 1 from public.subscriptions where user_id = %L', '11111111-1111-1111-1111-111111111111'), 0);
select ea_test.expect_error(format('insert into public.guests (wedding_id, first_name) values (%L, %L)', ea_test.v('wA'), 'Intruder'), 'row-level security|permission|forbidden');
select ea_test.expect_count(format('with u as (update public.weddings set couple_name = %L where id = %L returning 1) select * from u', 'HACKED', ea_test.v('wA')), 0);
select ea_test.expect_count(format('with d as (delete from public.tasks where wedding_id = %L returning 1) select * from d', ea_test.v('wA')), 0);
select ea_test.expect_error(format('select public.my_entitlements(%L)', ea_test.v('wA')), 'forbidden');
select ea_test.expect_error(format('select public.list_wedding_members(%L)', ea_test.v('wA')), 'forbidden');
select ea_test.expect_error(format('select public.queue_invitations(%L)', ea_test.v('wA')), 'feature_not_in_plan|forbidden|permission');
select ea_test.expect_error(format('select public.add_wedding_member(%L, %L, %L)', ea_test.v('wA'), 'ea-test-b@example.test', 'partner'), 'forbidden|not_owner|permission|42501');
-- B's own workspace works
select ea_test.expect_count(format('select 1 from public.tasks where wedding_id = %L', ea_test.v('wB')), 18);

-- ===== PRIVILEGE ESCALATION =====
select ea_test.expect_error('insert into public.user_roles (user_id, role) values (''22222222-2222-2222-2222-222222222222'', ''super_admin'')', 'row-level security|permission');
select ea_test.expect_hidden('with u as (update public.user_roles set role = ''super_admin'' where user_id = ''22222222-2222-2222-2222-222222222222'' returning 1) select * from u');
select ea_test.expect_error('update public.profiles set status = ''suspended'' where id = ''22222222-2222-2222-2222-222222222222''', 'super admin');
select ea_test.expect_hidden('select 1 from public.admin_logs');
select ea_test.expect_error('select public.admin_overview()', '.');
select ea_test.expect_error('select * from public.admin_clients()', '.');
select ea_test.expect_error('insert into public.plans (id, name, monthly_price) values (''x'', ''X'', 1)', 'row-level security|permission');
select ea_test.expect_hidden('with u as (update public.plans set monthly_price = 1 where id = ''premium'' returning 1) select * from u');
select ea_test.expect_hidden('select 1 from public.email_queue');
select ea_test.expect_error('insert into public.notifications (user_id, type, title) values (''22222222-2222-2222-2222-222222222222'', ''x'', ''y'')', 'row-level security|permission');
select ea_test.expect_error('insert into public.payments (user_id, amount, status, provider) values (''22222222-2222-2222-2222-222222222222'', 1, ''paid'', ''manual'')', 'row-level security|permission');

-- ===== SERVER-ONLY FUNCTIONS are not callable from the browser (authenticated or anon) =====
select ea_test.expect_error('select public.apply_payment(''22222222-2222-2222-2222-222222222222'', ''premium'', ''monthly'', 1, ''PHP'', ''manual'', ''hack1'', null, null, null, false)', 'permission denied');
select ea_test.expect_error('select public.apply_payment_failure(''22222222-2222-2222-2222-222222222222'', ''manual'', ''hack2'', 1)', 'permission denied');
select ea_test.expect_error('select public.provider_cancelled(''22222222-2222-2222-2222-222222222222'')', 'permission denied');
select ea_test.expect_error('select public.enqueue_email(''x@example.test'', ''welcome'', ''{}''::jsonb)', 'permission denied');
select ea_test.expect_error('select * from public.claim_emails(5)', 'permission denied');
select ea_test.expect_error('select public.process_subscription_lifecycle()', 'permission denied');
select ea_test.expect_error('select public.queue_rsvp_reminders()', 'permission denied');
select ea_test.expect_error('select public.recalc_storage()', 'permission denied');
select ea_test.expect_error('select public.rate_limit(''k'', 1, 60)', 'permission denied');
reset role;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('request.jwt.claim.sub', '', true);
select ea_test.expect_hidden('select 1 from public.guests');
select ea_test.expect_hidden('select 1 from public.weddings');
select ea_test.expect_hidden('select 1 from public.payments');
select ea_test.expect_error('select public.apply_payment(''22222222-2222-2222-2222-222222222222'', ''premium'', ''monthly'', 1, ''PHP'', ''manual'', ''hack3'', null, null, null, false)', 'permission denied');
select ea_test.expect_error('select public.refresh_my_storage(gen_random_uuid())', 'permission denied');
-- RSVP to an unpublished invitation is refused
select ea_test.expect_error(format('select public.submit_rsvp(%L, null, %L, null, %L, 1, null, null, null, ''{}''::jsonb)', ea_test.v('slugA'), 'Zed Zee', 'attending'), 'rsvp_closed');
reset role;

-- ===== PLAN ENFORCEMENT (Basic can't publish; Pro can) =====
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;
select ea_test.expect_error(format('update public.wedding_websites set is_published = true where wedding_id = %L', ea_test.v('wA')), 'feature_not_in_plan');
select ea_test.expect_error(format('insert into public.seating_tables (wedding_id, name) values (%L, %L)', ea_test.v('wA'), 'T1'), 'row-level security|permission');
reset role;

-- ===== PAYMENTS (server-side only): activation, idempotency, failure, grace, cancellation =====
select ea_test.assert((public.apply_payment('11111111-1111-1111-1111-111111111111', 'pro', 'monthly', 699, 'PHP', 'xendit', 'test-ref-1', null, null, null, false) ->> 'ok') = 'true', 'first payment applies');
select ea_test.assert((select plan_id = 'pro' and status = 'active' and trial_ends_at is null from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'), 'subscription is now active on Pro');
select ea_test.assert((select invoice_number like 'EA-%' from public.payments where provider_ref = 'test-ref-1'), 'invoice number assigned');
select ea_test.assert((public.apply_payment('11111111-1111-1111-1111-111111111111', 'pro', 'monthly', 699, 'PHP', 'xendit', 'test-ref-1', null, null, null, false) ->> 'duplicate') = 'true', 'replayed webhook is a duplicate');
select ea_test.expect_count('select 1 from public.payments where provider_ref = ''test-ref-1''', 1);
select ea_test.expect_count('select 1 from public.email_queue where template = ''payment_receipt'' and user_id = ''11111111-1111-1111-1111-111111111111''', 1);
select ea_test.assert((select (current_period_end > now() + interval '27 days') from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'), 'period extended by a month, once');

-- Pro can now publish; open RSVP works; abuse is rate-limited
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;
update public.wedding_websites set is_published = true where wedding_id = ea_test.v('wA')::uuid;
select ea_test.expect_count(format('select 1 from public.wedding_websites where wedding_id = %L and is_published', ea_test.v('wA')), 1);
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('request.jwt.claim.sub', '', true);
do $$ declare i integer; begin
  for i in 1..30 loop perform public.submit_rsvp(ea_test.v('slugA'), null, 'Guest Number' || i, null, 'attending', 1, null, null, null, '{}'::jsonb); end loop;
end $$;
select ea_test.expect_error(format('select public.submit_rsvp(%L, null, %L, null, %L, 1, null, null, null, ''{}''::jsonb)', ea_test.v('slugA'), 'One Too Many', 'attending'), 'rate_limited');
reset role;
select ea_test.expect_count(format('select 1 from public.notifications where wedding_id = %L', ea_test.v('wA')), 30);   -- couple notified of each RSVP

-- Failed payment => past_due with a grace period: still writable, then read-only. Data is never deleted.
select public.apply_payment_failure('11111111-1111-1111-1111-111111111111', 'stripe', 'test-fail-1', 699);
select ea_test.assert((select status = 'past_due' and grace_until > now() from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'), 'payment failure -> past_due + grace');
select ea_test.assert(public.wedding_writable(ea_test.v('wA')::uuid), 'writable during grace period');
update public.subscriptions set grace_until = now() - interval '1 hour' where user_id = '11111111-1111-1111-1111-111111111111';
select ea_test.assert(not public.wedding_writable(ea_test.v('wA')::uuid), 'read-only after grace period ends');
select public.apply_payment('11111111-1111-1111-1111-111111111111', 'pro', 'monthly', 699, 'PHP', 'stripe', 'test-ref-2', null, 'cus_x', 'sub_x', true);
select ea_test.assert((select status = 'active' and grace_until is null from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'), 'renewal restores active');
select ea_test.expect_count('select 1 from public.email_queue where template = ''subscription_renewal''', 1);

-- Promo codes apply once per paid invoice and respect limits
insert into public.promo_codes (code, discount_percent, max_redemptions) values ('TESTPROMO', 20, 1);
select public.apply_payment('11111111-1111-1111-1111-111111111111', 'pro', 'monthly', 559.20, 'PHP', 'xendit', 'test-ref-3', 'TESTPROMO', null, null, true);
select ea_test.assert((select redeemed_count = 1 from public.promo_codes where code = 'TESTPROMO'), 'promo redeemed exactly once');
select ea_test.assert((select discount_percent = 20 from public.subscriptions where user_id = '11111111-1111-1111-1111-111111111111'), 'discount stored on the subscription');
select public.apply_payment('11111111-1111-1111-1111-111111111111', 'pro', 'monthly', 559.20, 'PHP', 'xendit', 'test-ref-3', 'TESTPROMO', null, null, true);   -- replay
select ea_test.assert((select redeemed_count = 1 from public.promo_codes where code = 'TESTPROMO'), 'replayed payment must not redeem the promo twice');

-- ===== QR CHECK-IN on Premium: no double admission, no cross-tenant scanning =====
select public.apply_payment('11111111-1111-1111-1111-111111111111', 'premium', 'monthly', 1499, 'PHP', 'xendit', 'test-ref-4', null, null, null, false);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;
select ea_test.assert((public.queue_invitations(ea_test.v('wA')::uuid, true)) >= 1, 'invitation emails queued for guests with email');
reset role;
insert into ea_test.ctx select 'gtoken', token from public.guests where wedding_id = ea_test.v('wA')::uuid and email = 'secret@example.test';
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('request.jwt.claim.sub', '', true);
insert into ea_test.ctx select 'ptoken', public.submit_rsvp(ea_test.v('slugA'), ea_test.v('gtoken'), null, null, 'attending', 2, null, null, null, '{}'::jsonb) ->> 'pass_token';
reset role;
select ea_test.assert(ea_test.v('ptoken') is not null, 'Premium RSVP issues a guest QR pass');
-- another wedding's staff cannot scan it
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
set local role authenticated;
select ea_test.expect_error(format('select public.lookup_pass(%L)', ea_test.v('ptoken')), 'forbidden');
select ea_test.expect_error(format('select public.check_in_guest(%L, 1)', ea_test.v('ptoken')), 'forbidden');
reset role;
-- owner scans: 2 admitted, the third is refused
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true), set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
set local role authenticated;
select ea_test.assert((public.check_in_guest(ea_test.v('ptoken'), 2) ->> 'result') = 'ok', 'check-in of 2 authorised guests succeeds');
select ea_test.assert((public.check_in_guest(ea_test.v('ptoken'), 1) ->> 'result') <> 'ok', 'third person on a 2-person pass is refused');
select ea_test.assert((public.lookup_pass(ea_test.v('ptoken')) ->> 'remaining')::int = 0, 'nobody remaining');
reset role;

-- ===== CANCELLATION never deletes data =====
select public.provider_cancelled('11111111-1111-1111-1111-111111111111');
select ea_test.assert(not public.wedding_writable(ea_test.v('wA')::uuid), 'cancelled workspace is read-only');
select ea_test.expect_count(format('select 1 from public.tasks where wedding_id = %L', ea_test.v('wA')), 18);
select ea_test.assert((select count(*) from public.subscription_events where user_id = '11111111-1111-1111-1111-111111111111') >= 3, 'subscription history is kept');

-- ===== Rate limiter itself =====
select public.rate_limit('ea-test', 3, 60); select public.rate_limit('ea-test', 3, 60); select public.rate_limit('ea-test', 3, 60);
select ea_test.expect_error('select public.rate_limit(''ea-test'', 3, 60)', 'rate_limited');

select 'ALL SECURITY TESTS PASSED' as result;
rollback;
