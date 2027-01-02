\set ON_ERROR_STOP off
\set QUIET 1
set client_min_messages = notice;
reset role;

-- ---------- helpers ----------
drop schema if exists t cascade; create schema t;
create table t.ctx (k text primary key, v text);
create function t.ok(n text, c boolean) returns void language plpgsql as $$ begin if coalesce(c,false) then raise notice 'PASS  %', n; else raise warning 'FAIL  %', n; end if; end $$;
create function t.fails(n text, q text) returns void language plpgsql as $$ begin execute q; raise warning 'FAIL  % (no error raised)', n; exception when others then raise notice 'PASS  % [%]', n, left(sqlerrm, 70); end $$;
create function t.works(n text, q text) returns void language plpgsql as $$ begin execute q; raise notice 'PASS  %', n; exception when others then raise warning 'FAIL  % -> %', n, sqlerrm; end $$;
create function t.val(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return r; end $$;
create function t.vec(hot int) returns extensions.vector language sql immutable as $$ select ('[' || string_agg(case when i = hot then '1' else '0' end, ',') || ']')::extensions.vector from generate_series(1, 384) i $$;
create function t.affected(q text) returns int language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;
create table t.res (k text primary key, v jsonb);
create function t.try(q text) returns void language plpgsql as $$ begin execute q; exception when others then null; end $$;
grant usage on schema t to public; grant select, insert on t.ctx to public; grant select, insert on t.res to public;

create function t.denied(n text, q text) returns void language plpgsql as $$ begin execute q; raise warning 'FAIL  % (no error raised)', n; exception when others then
  if sqlerrm ~* 'row-level security|permission denied|forbidden|not_authorized|not allowed|feature_not_in_plan|only owners|cannot_|unauthor|protected column|invalid_role|not_found|user_not_found' then raise notice 'PASS  % [%]', n, left(sqlerrm, 60); else raise warning 'FAIL  % -> unexpected error: %', n, sqlerrm; end if; end $$;

truncate public.ai_usage_logs, public.ai_jobs, public.admin_logs;
delete from auth.users where email like '%@t.test';
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'a@t.test', '{"first_name":"A","last_name":"One"}'),
 ('00000000-0000-0000-0000-0000000000a3', 'c@t.test', '{"first_name":"C","last_name":"Victim"}'),
 ('00000000-0000-0000-0000-0000000000ad', 'admin@t.test', '{"first_name":"Ad","last_name":"Min"}'),
 ('00000000-0000-0000-0000-0000000000b0', 'stranger@t.test', '{"first_name":"S","last_name":"Tranger"}');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000ad', 'super_admin') on conflict do nothing;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into t.ctx select 'w1', public.create_wedding('Olivia', 'James', current_date + 120, 'Garden', 'classic', 100, 500000, 'pro', 'monthly')::text;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a3', false);
insert into t.ctx select 'w3', public.create_wedding('Cara', 'Dan', current_date + 60, 'Beach', 'boho', 80, 300000, 'premium', 'monthly')::text;
reset role;
-- victim data: a guest with a QR pass, a vendor, a payment-like secret
insert into public.guests (id, wedding_id, first_name, last_name, email, rsvp_status) select '50000000-0000-0000-0000-000000000001', v::uuid, 'Victim', 'Guest', 'victim.guest@secret.test', 'attending' from t.ctx where k='w3';
insert into public.qr_passes (wedding_id, guest_id, token, authorized_count) select v::uuid, '50000000-0000-0000-0000-000000000001', 'victim-token-0001', 2 from t.ctx where k='w3';
insert into public.vendors (wedding_id, name, category, quotation) select v::uuid, 'Secret Vendor', 'Venue', 99999 from t.ctx where k='w3';
update public.wedding_websites set is_published = true where wedding_id = (select v::uuid from t.ctx where k='w3');
insert into t.ctx select 'slug3', slug from public.weddings where id = (select v::uuid from t.ctx where k='w3');
insert into t.ctx select 'slug1', slug from public.weddings where id = (select v::uuid from t.ctx where k='w1');
update public.guests set token = 'guest-token-victim-0001' where id = '50000000-0000-0000-0000-000000000001';

\echo
\echo === A. Anonymous visitors ===
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select t.ok('anon sees no private rows in ' || tn || ' (saw ' || n || ')', n = 0) from (select tn, t.val('select count(*) from public.' || tn)::int n from unnest(array['profiles','user_roles','wedding_members','subscriptions','payments','guests','qr_passes','check_ins','vendors','vendor_payments','tasks','budget_items','wedding_media','email_queue','rate_limits','admin_logs','support_tickets','notifications','subscription_events','promo_codes','seating_tables','timeline_events','guest_groups','rsvp_questions']) tn) x;
select t.ok('anon cannot list unpublished weddings (sees published only)', (select count(*) from public.weddings where not is_published) = 0);
select t.ok('anon can read the plans (public pricing): ' || (select count(*) from public.plans) || ' rows', (select count(*) from public.plans) > 0);
select t.ok('anon sees no AI-switch or private settings: ' || coalesce((select string_agg(key, ',') from public.platform_settings), 'none'), (select count(*) from public.platform_settings where key like 'ai%' or key like '%secret%' or key like '%key%') = 0);
select t.denied('anon cannot insert into plans', $$insert into public.plans (id, name) values ('hack', 'Hack')$$);
select t.denied('anon cannot insert into user_roles', $$insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000b0', 'super_admin')$$);
select t.denied('anon cannot insert into platform_settings', $$insert into public.platform_settings (key, value) values ('x', '1'::jsonb)$$);
select t.ok('anon cannot update platform_settings (0 rows)', t.affected($$update public.platform_settings set value = 'true'::jsonb$$) = 0);
select t.ok('anon cannot update weddings (0 rows)', t.affected($$update public.weddings set is_published = false$$) = 0);
select t.ok('anon cannot delete guests (0 rows)', t.affected($$delete from public.guests$$) = 0);
select t.denied('anon: admin_clients', $$select * from public.admin_clients()$$);
select t.denied('anon: admin_overview', $$select public.admin_overview()$$);
select t.denied('anon: add_wedding_member', format($$select public.add_wedding_member(%L, 'a@t.test', 'partner')$$, (select v from t.ctx where k='w3')));
select t.denied('anon: remove_wedding_member', format($$select public.remove_wedding_member(%L, '00000000-0000-0000-0000-0000000000a3')$$, (select v from t.ctx where k='w3')));
select t.denied('anon: list_wedding_members', format($$select * from public.list_wedding_members(%L)$$, (select v from t.ctx where k='w3')));
select t.denied('anon: my_entitlements', format($$select public.my_entitlements(%L)$$, (select v from t.ctx where k='w3')));
select t.denied('anon: check_in_guest with a real pass token', $$select public.check_in_guest('victim-token-0001', 1)$$);
select t.denied('anon: lookup_pass with a real pass token', $$select public.lookup_pass('victim-token-0001')$$);
select t.ok('anon: a made-up pass token only says invalid', public.lookup_pass('nope-nope-nope')->>'result' = 'invalid');
select t.fails('anon cannot create a wedding', $$select public.create_wedding('X','Y',current_date+1,'v','s',1,1,'basic','monthly')$$);
select t.works('anon cancel_my_subscription is a harmless no-op', $$select public.cancel_my_subscription()$$);
reset role;
select t.ok('...and cancelled nobody', (select count(*) from public.subscriptions where status = 'cancelled') = 0);
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select t.ok('anon can load a published invitation by its slug', public.public_wedding((select v from t.ctx where k='slug3'))  is not null);
select t.ok('...and it does not leak owner id, email or billing', public.public_wedding((select v from t.ctx where k='slug3'))::text !~* 'owner_id|owner|email|subscription|payment|storage_bytes|a3\b');
select t.ok('guest link with the right token returns that guest only', (public.get_my_rsvp((select v from t.ctx where k='slug3'), 'guest-token-victim-0001')::text like '%Victim%'));
select t.ok('guest link with a wrong token returns nothing', coalesce(public.get_my_rsvp((select v from t.ctx where k='slug3'), 'guest-token-WRONG-0000')::text, 'null') in ('null', '{}'));
select t.ok('a guest token only works for its own wedding slug', coalesce(public.get_my_rsvp((select v from t.ctx where k='slug1'), 'guest-token-victim-0001')::text, 'null') not like '%Victim%');
select t.ok('guest pass needs the right token', coalesce(public.get_guest_pass((select v from t.ctx where k='slug3'), 'guest-token-WRONG-0000')::text, 'null') not like '%victim-token-0001%');
select t.ok('an unknown slug returns nothing', public.public_wedding('no-such-wedding-slug') is null or public.public_wedding('no-such-wedding-slug')::text = 'null');
reset role;

\echo
\echo === B. A signed-in couple against another couple's data ===
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.ok('A sees no rows of C in ' || tn || ' (saw ' || n || ')', n = 0) from (select tn, t.val('select count(*) from public.' || tn || ' where wedding_id = ' || quote_literal((select v from t.ctx where k='w3')))::int n from unnest(array['guests','qr_passes','vendors','tasks','budget_items','wedding_members','guest_groups','timeline_events','seating_tables','check_ins','vendor_payments','wedding_media','notifications']) tn) x;
select t.ok('A sees only own profile', (select count(*) from public.profiles) = 1);
select t.ok('A sees only own subscription', (select count(*) from public.subscriptions) = 1);
select t.ok('A sees no payments of others', (select count(*) from public.payments) = 0);
select t.ok('A can see C''s wedding only because it is published (public page), not as a member', not public.is_wedding_member((select v::uuid from t.ctx where k='w3')));
select t.ok('A cannot upgrade own plan by updating the subscription (0 rows)', t.affected($$update public.subscriptions set plan_id = 'premium', status = 'active'$$) = 0);
select t.denied('A cannot insert a subscription', $$insert into public.subscriptions (user_id, plan_id, status) values ('00000000-0000-0000-0000-0000000000a1', 'premium', 'active')$$);
select t.denied('A cannot insert a payment', $$insert into public.payments (user_id) values ('00000000-0000-0000-0000-0000000000a1')$$);
select t.denied('A cannot make themselves super admin', $$insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000a1', 'super_admin')$$);
select t.denied('A cannot change any role row', $$update public.user_roles set role = 'super_admin'$$);
select t.denied('A cannot create a plan', $$insert into public.plans (id, name) values ('free', 'Free')$$);
select t.ok('A cannot edit plan prices (0 rows)', t.affected($$update public.plans set monthly_price = 0$$) = 0);
select t.denied('A cannot create a promo code', $$insert into public.promo_codes (code) values ('FREE100')$$);
select t.ok('A cannot change platform settings (0 rows)', t.affected($$update public.platform_settings set value = '"x"'::jsonb$$) = 0);
select t.ok('A cannot read admin logs', (select count(*) from public.admin_logs) = 0);
select t.ok('A cannot take over C''s wedding (0 rows)', t.affected(format($$update public.weddings set owner_id = '00000000-0000-0000-0000-0000000000a1' where id = %L$$, (select v from t.ctx where k='w3'))) = 0);
select t.ok('A cannot edit C''s guests (0 rows)', t.affected(format($$update public.guests set first_name = 'pwned' where wedding_id = %L$$, (select v from t.ctx where k='w3'))) = 0);
select t.ok('A cannot delete C''s vendors (0 rows)', t.affected(format($$delete from public.vendors where wedding_id = %L$$, (select v from t.ctx where k='w3'))) = 0);
select t.denied('A cannot insert a task into C''s wedding', format($$insert into public.tasks (wedding_id, title) values (%L, 'planted')$$, (select v from t.ctx where k='w3')));
select t.denied('A cannot insert a guest into C''s wedding', format($$insert into public.guests (wedding_id, first_name, last_name) values (%L, 'x', 'y')$$, (select v from t.ctx where k='w3')));
select t.try(format($$update public.weddings set storage_bytes = 0, status = 'suspended', guest_count = 0 where id = %L$$, (select v from t.ctx where k='w1')));
reset role;
select t.ok('A cannot tamper with own protected wedding columns (status stays active)', (select status from public.weddings where id = (select v::uuid from t.ctx where k='w1')) = 'active');
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('A cannot call admin_clients', $$select * from public.admin_clients()$$);
select t.denied('A cannot call admin_overview', $$select public.admin_overview()$$);
select t.denied('A cannot add a member to C''s wedding', format($$select public.add_wedding_member(%L, 'stranger@t.test', 'partner')$$, (select v from t.ctx where k='w3')));
select t.denied('A cannot remove C''s owner', format($$select public.remove_wedding_member(%L, '00000000-0000-0000-0000-0000000000a3')$$, (select v from t.ctx where k='w3')));
select t.denied('A cannot list C''s members (emails)', format($$select * from public.list_wedding_members(%L)$$, (select v from t.ctx where k='w3')));
select t.denied('A cannot read C''s entitlements', format($$select public.my_entitlements(%L)$$, (select v from t.ctx where k='w3')));
select t.denied('A cannot check in C''s guest', $$select public.check_in_guest('victim-token-0001', 1)$$);
select t.denied('A cannot look up C''s pass', $$select public.lookup_pass('victim-token-0001')$$);
select t.denied('A cannot post to C''s guest list via submit_rsvp without being a guest', $$select public.submit_rsvp('nonexistent-slug-zzz', null, 'X', 'x@x.test', 'attending', 1, null, null, null, '{}'::jsonb)$$) ;
reset role;

\echo
\echo === C. Member management ===
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('pro plan cannot add a coordinator (premium feature)', format($$select public.add_wedding_member(%L, 'stranger@t.test', 'coordinator')$$, (select v from t.ctx where k='w1')));
select t.denied('an unknown role is refused', format($$select public.add_wedding_member(%L, 'stranger@t.test', 'owner')$$, (select v from t.ctx where k='w1')));
select t.fails('an unregistered email is refused', format($$select public.add_wedding_member(%L, 'nobody@nowhere.test', 'partner')$$, (select v from t.ctx where k='w1')));
select t.works('owner can add a partner', format($$select public.add_wedding_member(%L, 'stranger@t.test', 'partner')$$, (select v from t.ctx where k='w1')));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select t.ok('the new partner can now see the wedding', (select count(*) from public.weddings where id = (select v::uuid from t.ctx where k='w1')) = 1);
select t.denied('a partner cannot add more members (owner only)', format($$select public.add_wedding_member(%L, 'a@t.test', 'partner')$$, (select v from t.ctx where k='w1')));
select t.denied('a partner cannot remove the owner', format($$select public.remove_wedding_member(%L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w1')));
select t.ok('a partner cannot make themselves owner (0 rows)', t.affected($$update public.wedding_members set role = 'owner'$$) = 0);
select t.denied('a partner cannot change the wedding owner', format($$update public.weddings set owner_id = '00000000-0000-0000-0000-0000000000b0' where id = %L$$, (select v from t.ctx where k='w1')));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.works('owner can remove the partner', format($$select public.remove_wedding_member(%L, '00000000-0000-0000-0000-0000000000b0')$$, (select v from t.ctx where k='w1')));
select t.denied('the owner cannot be removed', format($$select public.remove_wedding_member(%L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w1')));
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select t.ok('the removed partner loses access at once', (select count(*) from public.weddings where id = (select v::uuid from t.ctx where k='w1')) = 0);
reset role;

\echo
\echo === D. Super admin ===
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.works('admin_overview runs', $$select public.admin_overview()$$);
select t.works('admin_clients runs', $$select * from public.admin_clients()$$);
select t.ok('admin sees clients', (select count(*) from public.admin_clients()) >= 2);
select t.ok('admin can edit a plan price', t.affected($$update public.plans set monthly_price = monthly_price + 1 where id = 'basic'$$) = 1);
reset role;
select t.ok('...and the change is in the audit log', (select count(*) from public.admin_logs where table_name = 'plans') >= 1);
update public.plans set monthly_price = monthly_price - 1 where id = 'basic';

\echo
\echo === E. Storage policies ===
insert into storage.objects (bucket_id, name) select 'wedding-media', v || '/seed.jpg' from t.ctx where k='w3';
insert into storage.objects (bucket_id, name) select 'wedding-private', v || '/contract.pdf' from t.ctx where k='w3';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.works('A can upload into own wedding folder (media)', format($$insert into storage.objects (bucket_id, name, owner) values ('wedding-media', %L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w1') || '/hero.jpg'));
select t.denied('A cannot upload into C''s folder (media)', format($$insert into storage.objects (bucket_id, name, owner) values ('wedding-media', %L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w3') || '/evil.jpg'));
select t.works('A can upload music into own folder (audio)', format($$insert into storage.objects (bucket_id, name, owner) values ('wedding-audio', %L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w1') || '/song.mp3'));
select t.denied('A cannot upload music into C''s folder', format($$insert into storage.objects (bucket_id, name, owner) values ('wedding-audio', %L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w3') || '/evil.mp3'));
select t.ok('public photo bucket is readable by design (invitation photos)', (select count(*) from storage.objects where bucket_id = 'wedding-media' and name like (select v from t.ctx where k='w3') || '/%') = 1);
select t.ok('A cannot list C''s PRIVATE files (receipts, contracts)', (select count(*) from storage.objects where bucket_id = 'wedding-private' and name like (select v from t.ctx where k='w3') || '/%') = 0);
select t.denied('A cannot upload into C''s private folder', format($$insert into storage.objects (bucket_id, name, owner) values ('wedding-private', %L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w3') || '/evil.pdf'));
select t.works('A can upload a receipt into own private folder', format($$insert into storage.objects (bucket_id, name, owner) values ('wedding-private', %L, '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k='w1') || '/receipt.pdf'));
select t.ok('A cannot delete C''s files, public or private (0 rows)', t.affected(format($$delete from storage.objects where name like %L$$, (select v from t.ctx where k='w3') || '/%')) = 0);
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select t.denied('anon cannot upload', $$insert into storage.objects (bucket_id, name) values ('wedding-media', 'anything/x.jpg')$$);
reset role;

\echo
\echo === F. Guest photo uploads (upload slots) ===
reset role;
select set_config('request.jwt.claim.sub', '', false);
truncate public.rate_limits;
delete from public.guest_upload_slots;
set role anon;
select t.denied('anon cannot upload straight into a guest folder (no slot)', format($$insert into storage.objects (bucket_id, name) values ('wedding-media', %L)$$, (select v from t.ctx where k='w3') || '/guest/made-up.jpg'));
select t.denied('anon cannot read the slot table', $$select count(*) from public.guest_upload_slots$$);
select t.denied('anon cannot write the slot table', format($$insert into public.guest_upload_slots (path, wedding_id) values ('x', %L)$$, (select v from t.ctx where k='w3')));
select t.denied('anon cannot request a slot directly (it must go through the CAPTCHA-checked function)', format($$select public.request_guest_photo_upload(%L, '1.1.1.1')$$, (select v from t.ctx where k='slug3')));
select t.fails('the old one-argument slot function is gone', format($$select public.request_guest_photo_upload(%L)$$, (select v from t.ctx where k='slug3')));
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('a signed-in user cannot request a slot directly either', format($$select public.request_guest_photo_upload(%L, '1.1.1.1')$$, (select v from t.ctx where k='slug3')));
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role service_role;
select t.fails('slot refused when the plan has no photo sharing (Pro)', format($$select public.request_guest_photo_upload(%L, '2.2.2.2')$$, (select v from t.ctx where k='slug1')));
select t.fails('slot refused for an unknown wedding', $$select public.request_guest_photo_upload('no-such-wedding-zzz', '2.2.2.2')$$);
select t.works('the server can request a slot for a wedding with photo sharing', format($$insert into t.ctx select 'slot1', public.request_guest_photo_upload(%L, '2.2.2.2')$$, (select v from t.ctx where k='slug3')));
reset role;
set role anon;
select t.ok('the slot is a file name inside that wedding''s guest folder', (select v from t.ctx where k='slot1') like (select v from t.ctx where k='w3') || '/guest/%.jpg');
select t.denied('another file name next to the slot is still refused', format($$insert into storage.objects (bucket_id, name) values ('wedding-media', %L)$$, (select v from t.ctx where k='w3') || '/guest/other-name.jpg'));
select t.denied('a slot name cannot be used in a different folder', format($$insert into storage.objects (bucket_id, name) values ('wedding-media', %L)$$, (select v from t.ctx where k='w1') || '/guest/' || split_part((select v from t.ctx where k='slot1'), '/guest/', 2)));
select t.denied('a slot cannot be used in the private bucket', format($$insert into storage.objects (bucket_id, name) values ('wedding-private', %L)$$, (select v from t.ctx where k='slot1')));
select t.fails('registering a photo before uploading it is refused', format($$select public.register_guest_photo(%L, %L, 'Early')$$, (select v from t.ctx where k='slug3'), (select v from t.ctx where k='slot1')));
select t.works('the guest can upload to exactly the slot name', format($$insert into storage.objects (bucket_id, name) values ('wedding-media', %L)$$, (select v from t.ctx where k='slot1')));
select t.fails('the same slot cannot be uploaded twice', format($$insert into storage.objects (bucket_id, name) values ('wedding-media', %L)$$, (select v from t.ctx where k='slot1')));
select t.fails('a slot for one wedding cannot be registered against another', format($$select public.register_guest_photo(%L, %L, 'Wrong')$$, (select v from t.ctx where k='slug1'), (select v from t.ctx where k='slot1')));
select t.works('the guest can register the uploaded photo', format($$select public.register_guest_photo(%L, %L, 'Guest One')$$, (select v from t.ctx where k='slug3'), (select v from t.ctx where k='slot1')));
select t.fails('a slot can only be registered once', format($$select public.register_guest_photo(%L, %L, 'Again')$$, (select v from t.ctx where k='slug3'), (select v from t.ctx where k='slot1')));
reset role;
select t.ok('exactly one guest photo was recorded', (select count(*) from public.wedding_media where wedding_id = (select v::uuid from t.ctx where k='w3') and kind = 'guest_photo') = 1);
select t.ok('the slot is marked used', (select used_at is not null from public.guest_upload_slots where path = (select v from t.ctx where k='slot1')));
-- a real file with no slot can never be registered, and an expired slot cannot be used
insert into storage.objects (bucket_id, name) select 'wedding-media', v || '/guest/noslot.jpg' from t.ctx where k='w3';
insert into public.guest_upload_slots (path, wedding_id, created_at, expires_at) select v || '/guest/expired.jpg', v::uuid, now() - interval '20 minutes', now() - interval '5 minutes' from t.ctx where k='w3';
set role anon;
select t.fails('an uploaded file with no slot cannot be registered', format($$select public.register_guest_photo(%L, %L, 'Sneaky')$$, (select v from t.ctx where k='slug3'), (select v from t.ctx where k='w3') || '/guest/noslot.jpg'));
select t.denied('an expired slot cannot be uploaded to', format($$insert into storage.objects (bucket_id, name) values ('wedding-media', %L)$$, (select v from t.ctx where k='w3') || '/guest/expired.jpg'));
reset role;
-- the per-wedding album cap (300), then the per-visitor rate limit (10 an hour)
truncate public.rate_limits;
insert into public.wedding_media (wedding_id, path, kind) select v::uuid, v || '/guest/bulk-' || g || '.jpg', 'guest_photo' from t.ctx, generate_series(1, 300) g where k='w3';
set role service_role;
select t.fails('no new slot when the album already holds 300 guest photos', format($$select public.request_guest_photo_upload(%L, '3.3.3.3')$$, (select v from t.ctx where k='slug3')));
reset role;
delete from public.wedding_media where wedding_id = (select v::uuid from t.ctx where k='w3') and kind = 'guest_photo';
truncate public.rate_limits;
set role service_role;
do $$
declare i int; blocked_at int := 0;
begin
  for i in 1..14 loop
    begin perform public.request_guest_photo_upload((select v from t.ctx where k='slug3'), '4.4.4.4');
    exception when others then blocked_at := i; exit; end;
  end loop;
  insert into t.ctx values ('blocked_at', blocked_at::text);
end $$;
reset role;
select t.ok('one visitor address is rate-limited after 10 slots in an hour (blocked at request ' || (select v from t.ctx where k='blocked_at') || ')', (select v::int from t.ctx where k='blocked_at') = 11);
set role service_role;
select t.works('a different visitor address is not affected by that limit', format($$select public.request_guest_photo_upload(%L, '5.5.5.5')$$, (select v from t.ctx where k='slug3')));
select t.works('a missing visitor address still gets a (shared) limit rather than skipping it', format($$select public.request_guest_photo_upload(%L, null)$$, (select v from t.ctx where k='slug3')));
reset role;
truncate public.rate_limits;

\echo
\echo === G. All users report and inquiries (migration 016) ===
reset role;
select set_config('request.jwt.claim.sub', '', false);
truncate public.rate_limits;
delete from public.contact_inquiries;
set role anon;
select t.denied('anon cannot run the all-users report', $$select * from public.admin_users()$$);
select t.denied('anon cannot send an inquiry straight to the database', $$select public.submit_inquiry('X', 'x@x.test', 'general', 'hi', '1.1.1.1')$$);
select t.denied('anon cannot read inquiries', $$select count(*) from public.contact_inquiries$$);
select t.denied('anon cannot write inquiries', $$insert into public.contact_inquiries (name, email, message) values ('x', 'x@x.test', 'y')$$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('a couple cannot run the all-users report', $$select * from public.admin_users()$$);
select t.denied('a couple cannot call submit_inquiry', $$select public.submit_inquiry('X', 'x@x.test', 'general', 'hi', '1.1.1.1')$$);
select t.ok('a couple sees no inquiries', (select count(*) from public.contact_inquiries) = 0);
reset role;
set role service_role;
select t.works('the server can store an inquiry', $$insert into t.ctx select 'inq1', public.submit_inquiry('  Maria Cruz ', ' Maria@Example.test ', 'sales', ' Do you have a yearly plan? ', '6.6.6.6')::text$$);
select t.ok('the same message again within a day returns the first one', public.submit_inquiry('Maria Cruz', 'maria@example.test', 'sales', 'Do you have a yearly plan?', '6.6.6.6')::text = (select v from t.ctx where k = 'inq1'));
select t.fails('an invalid email is refused', $$select public.submit_inquiry('A', 'not-an-email', 'general', 'hi', '7.7.7.7')$$);
select t.fails('an empty message is refused', $$select public.submit_inquiry('A', 'a@a.test', 'general', '   ', '7.7.7.7')$$);
select t.fails('an unknown topic is refused', $$select public.submit_inquiry('A', 'a@a.test', 'hacking', 'hi', '7.7.7.7')$$);
select t.fails('a message over 4000 characters is refused', $$select public.submit_inquiry('A', 'a@a.test', 'general', repeat('x', 4001), '7.7.7.7')$$);
select t.ok('name, email and message are trimmed and the email lower-cased', (select name = 'Maria Cruz' and email = 'maria@example.test' and message = 'Do you have a yearly plan?' and status = 'new' from public.contact_inquiries where id::text = (select v from t.ctx where k = 'inq1')));
do $$ declare i int; b int := 0; begin
  for i in 1..8 loop begin perform public.submit_inquiry('Spam', 'spam@x.test', 'general', 'message ' || i, '8.8.8.8'); exception when others then b := i; exit; end; end loop;
  insert into t.ctx values ('inq_blocked_at', b::text); end $$;
reset role;
select t.ok('one visitor address is limited to 5 inquiries an hour (blocked at ' || (select v from t.ctx where k = 'inq_blocked_at') || ')', (select v::int from t.ctx where k = 'inq_blocked_at') = 6);
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.works('the super admin can run the all-users report', $$select * from public.admin_users()$$);
select t.ok('the report lists every account, including users with no couple role', (select count(*) from public.admin_users()) = (select count(*) from auth.users));
select t.ok('the report shows the admin''s roles', (select 'super_admin' = any(roles) from public.admin_users() where email = 'admin@t.test'));
select t.ok('the super admin can read inquiries', (select count(*) from public.contact_inquiries) >= 1);
select t.works('the super admin can mark an inquiry replied and add a note', $$update public.contact_inquiries set status = 'replied', admin_notes = 'Answered by email' where email = 'maria@example.test'$$);
select t.fails('an invalid status is refused', $$update public.contact_inquiries set status = 'deleted' where email = 'maria@example.test'$$);
reset role;
select t.ok('the admin change was written to the activity log', (select count(*) from public.admin_logs where table_name = 'contact_inquiries' and action = 'update') >= 1);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
set role authenticated;
select t.ok('a couple still sees no inquiries after the admin edit', (select count(*) from public.contact_inquiries) = 0);
select t.ok('a couple cannot change an inquiry (0 rows)', t.affected($$update public.contact_inquiries set status = 'archived'$$) = 0);
select t.ok('a couple cannot delete an inquiry (0 rows)', t.affected($$delete from public.contact_inquiries$$) = 0);
reset role;
truncate public.rate_limits;

\echo
\echo === H. Admin attention report (migration 017) ===
reset role;
select set_config('request.jwt.claim.sub', '', false);
delete from public.contact_inquiries; delete from public.support_tickets;
set role anon;
select t.denied('anon cannot run the attention report', $$select public.admin_attention()$$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('a couple cannot run the attention report', $$select public.admin_attention()$$);
reset role;
insert into public.contact_inquiries (name, email, message, status) values ('A', 'a@a.test', 'one', 'new'), ('B', 'b@b.test', 'two', 'new'), ('C', 'c@c.test', 'three', 'replied');
insert into public.support_tickets (subject, status) values ('s1', 'open'), ('s2', 'pending'), ('s3', 'resolved');
update public.subscriptions set status = 'trialing', trial_ends_at = now() + interval '3 days' where user_id = '00000000-0000-0000-0000-0000000000a1';
update public.subscriptions set status = 'past_due' where user_id = '00000000-0000-0000-0000-0000000000a3';
update auth.users set email_confirmed_at = null, created_at = now() - interval '5 days' where email = 'stranger@t.test';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.ok('new inquiries are counted (2 new of 3)', (public.admin_attention() ->> 'new_inquiries')::int = 2);
select t.ok('open and pending tickets are counted (2 of 3)', (public.admin_attention() ->> 'open_tickets')::int = 2);
select t.ok('past-due subscriptions are counted', (public.admin_attention() ->> 'past_due')::int >= 1);
select t.ok('trials ending within 7 days are counted', (public.admin_attention() ->> 'trials_ending')::int >= 1);
select t.ok('accounts unverified for over two days are counted', (public.admin_attention() ->> 'unverified')::int >= 1);
select t.ok('the report holds only counts (no personal data)', (select bool_and(jsonb_typeof(v) = 'number') from jsonb_each(public.admin_attention()) e(k, v)));
reset role;
delete from public.contact_inquiries; delete from public.support_tickets;

\echo
\echo === I. Admin wedding detail (migration 021) ===
reset role;
set role anon;
select t.denied('anon cannot open a wedding detail', format($$select public.admin_wedding_detail(%L)$$, (select v from t.ctx where k='w3')));
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('a couple cannot open a wedding detail (not even their own)', format($$select public.admin_wedding_detail(%L)$$, (select v from t.ctx where k='w1')));
select t.denied('a couple cannot open another couple''s wedding detail', format($$select public.admin_wedding_detail(%L)$$, (select v from t.ctx where k='w3')));
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.denied('an unknown wedding id is refused', $$select public.admin_wedding_detail('99999999-9999-9999-9999-999999999999')$$);
select t.ok('the admin gets the wedding, owner, team and website', (select (d -> 'wedding' ->> 'couple_name') = 'Cara & Dan' and (d -> 'owner' ->> 'email') = 'c@t.test' and jsonb_array_length(d -> 'team') = 1 and (d -> 'website' ->> 'is_published')::boolean and (d -> 'wedding' ->> 'slug') = (select v from t.ctx where k='slug3') from (select public.admin_wedding_detail((select v::uuid from t.ctx where k='w3')) d) x));
select t.ok('guest totals are exact (one attending guest)', (select (d -> 'guests' ->> 'total')::int = 1 and (d -> 'guests' ->> 'attending')::int = 1 and (d -> 'guests' ->> 'pending')::int = 0 from (select public.admin_wedding_detail((select v::uuid from t.ctx where k='w3')) d) x));
select t.ok('vendor and budget totals come through', (select (d -> 'vendors' ->> 'total')::int = 1 and (d -> 'budget' ->> 'total_budget')::numeric = 300000 from (select public.admin_wedding_detail((select v::uuid from t.ctx where k='w3')) d) x));
select t.ok('checklist totals include the recommended tasks and count overdue ones', (select (d -> 'tasks' ->> 'total')::int > 50 and (d -> 'tasks' ->> 'overdue')::int >= 0 and (d -> 'tasks' ->> 'done')::int = 0 from (select public.admin_wedding_detail((select v::uuid from t.ctx where k='w3')) d) x));
select t.ok('it carries no guest names, emails, vendor names or tokens', (select position('victim.guest@secret.test' in d::text) = 0 and position('Victim Guest' in d::text) = 0 and position('"first_name"' in d::text) = 0 and position('Secret Vendor' in d::text) = 0 and position('guest-token-victim-0001' in d::text) = 0 and position('victim-token-0001' in d::text) = 0 from (select public.admin_wedding_detail((select v::uuid from t.ctx where k='w3')) d) x));
select t.ok('every section other than the wedding, owner, team, subscription and website is numbers only', (select bool_and(jsonb_typeof(v) = 'number' or (k in ('guests', 'tasks', 'budget', 'vendors') and (select bool_and(jsonb_typeof(x) = 'number') from jsonb_each(v) e(kk, x))) or k in ('wedding', 'owner', 'subscription', 'website', 'team')) from jsonb_each(public.admin_wedding_detail((select v::uuid from t.ctx where k='w3'))) e(k, v)));
reset role;


\echo
\echo === J. System check (migration 022) ===
reset role;
set role anon;
select t.denied('anon cannot run the schema check', $$select public.admin_schema_check(array['table:plans'])$$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.denied('a couple cannot run the schema check', $$select public.admin_schema_check(array['table:plans'])$$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.ok('the admin sees exactly the objects that exist', public.admin_schema_check(array['table:plans','table:no_such_table','fn:admin_schema_check','fn:no_such_fn','ext:vector','ext:no_such_ext']) @> array['table:plans','fn:admin_schema_check','ext:vector'] and array_length(public.admin_schema_check(array['table:plans','table:no_such_table','fn:admin_schema_check','fn:no_such_fn','ext:vector','ext:no_such_ext']), 1) = 3);
select t.ok('every object the app lists as created by a migration exists once all migrations are applied', array_length(public.admin_schema_check(:'all_probes'::text[]), 1) = array_length(:'all_probes'::text[], 1));
select t.ok('odd names are ignored, not run', coalesce(array_length(public.admin_schema_check(array['table:plans; drop table public.plans','fn:','table:','bogus:x','TABLE:plans',':']), 1), 0) = 0);
select t.ok('the plans table is still there after those odd names', to_regclass('public.plans') is not null);
select t.ok('an empty list or nothing gives an empty answer', coalesce(array_length(public.admin_schema_check(array[]::text[]), 1), 0) = 0 and coalesce(array_length(public.admin_schema_check(null), 1), 0) = 0);
select t.fails('more than 200 probes are refused', $$select public.admin_schema_check(array(select 'table:plans' from generate_series(1, 201)))$$);
reset role;
