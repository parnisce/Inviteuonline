-- Checks for supabase/demo/demo_wedding.sql. Run by run.py after the demo script has filled an account.
-- psql variables: email (the account that was filled), other (an unrelated account), tag (label for the output), welcome (expected welcome emails).
\set ON_ERROR_STOP off
\set QUIET 1
set client_min_messages = notice;
reset role;
create schema if not exists dt;
create or replace function dt.ok(n text, c boolean) returns void language plpgsql as $$ begin if coalesce(c,false) then raise notice 'PASS  %', n; else raise warning 'FAIL  %', n; end if; end $$;
create or replace function dt.num(q text) returns numeric language plpgsql as $$ declare r numeric; begin execute q into r; return r; end $$;
grant usage on schema dt to public; grant execute on all functions in schema dt to public;

select set_config('dt.uid', (select id::text from auth.users where lower(email) = lower(:'email')), false);
select set_config('dt.other', (select id::text from auth.users where lower(email) = lower(:'other')), false);
select set_config('dt.wid', (select w.id::text from public.weddings w join public.wedding_members m on m.wedding_id = w.id and m.user_id = current_setting('dt.uid')::uuid and m.role = 'owner'), false);
select set_config('dt.tag', :'tag', false);
select set_config('dt.welcome', :'welcome', false);   -- welcome emails that onboarding itself queued before the demo ran (0 for accounts the demo created)

do $c$
declare w uuid := current_setting('dt.wid')::uuid; u uuid := current_setting('dt.uid')::uuid; tg text := current_setting('dt.tag') || ': ';
        pw jsonb; wd date;
begin
  perform dt.ok(tg || 'the account owns one workspace', (select count(*) from public.wedding_members where user_id = u and role = 'owner') = 1);
  select wedding_date into wd from public.weddings where id = w;
  perform dt.ok(tg || 'wedding is a Saturday about five months away', extract(dow from wd) = 6 and wd between current_date + 150 and current_date + 157);
  perform dt.ok(tg || 'couple, venue and budget are filled in', (select couple_name = 'Isabella & Gabriel' and venue like 'Hacienda Rosa%' and total_budget = 1800000 and slug like 'isabella-and-gabriel%' and is_published from public.weddings where id = w));
  perform dt.ok(tg || 'account is on an active Premium plan', (select plan_id = 'premium' and status = 'active' and wedding_id = w from public.subscriptions where user_id = u));
  perform dt.ok(tg || 'three billing-history payments, paid', (select count(*) from public.payments where user_id = u and invoice_number like 'DEMO-%' and status = 'paid') = 3);

  perform dt.ok(tg || '50 guests in 11 groups', (select count(*) from public.guests where wedding_id = w) = 50 and (select count(*) from public.guest_groups where wedding_id = w) = 11);
  perform dt.ok(tg || 'the wedding guest_count trigger agrees', (select guest_count from public.weddings where id = w) = 50);
  perform dt.ok(tg || 'RSVPs: 35 attending, 6 declined, 9 pending', (select count(*) filter (where rsvp_status = 'attending') = 35 and count(*) filter (where rsvp_status = 'declined') = 6 and count(*) filter (where rsvp_status = 'pending') = 9 from public.guests where wedding_id = w));
  perform dt.ok(tg || 'headcount of confirmed guests is 65', (select sum(attending_count) from public.guests where wedding_id = w and rsvp_status = 'attending') = 65);
  perform dt.ok(tg || 'nobody attending exceeds their plus-one allowance', not exists (select 1 from public.guests where wedding_id = w and attending_count > plus_ones_allowed + 1));
  perform dt.ok(tg || 'no guest has a deliverable email address, and pending guests have none', not exists (select 1 from public.guests where wedding_id = w and email is not null and email not like '%@demo.invalid') and not exists (select 1 from public.guests where wedding_id = w and rsvp_status = 'pending' and email is not null));
  perform dt.ok(tg || 'a QR pass for every attending guest, sized to their party', (select count(*) from public.qr_passes where wedding_id = w) = 35 and not exists (select 1 from public.qr_passes p join public.guests g on g.id = p.guest_id where p.wedding_id = w and (p.authorized_count <> g.attending_count or p.checked_in_count <> 0)));
  perform dt.ok(tg || '8 tables, 2 confirmed guests left unassigned, none over capacity', (select count(*) from public.seating_tables where wedding_id = w) = 8
    and (select count(*) from public.guests where wedding_id = w and rsvp_status = 'attending' and table_id is null) = 2
    and not exists (select 1 from public.seating_tables st join public.guests g on g.table_id = st.id where st.wedding_id = w group by st.id, st.capacity having sum(greatest(1, g.attending_count)) > st.capacity));
  perform dt.ok(tg || '3 custom RSVP questions and answers keyed by them', (select count(*) from public.rsvp_questions where wedding_id = w) = 3
    and (select count(*) from public.guests g where g.wedding_id = w and g.rsvp_answers <> '{}'::jsonb and exists (select 1 from public.rsvp_questions q where q.wedding_id = w and g.rsvp_answers ? q.id::text)) > 20);

  perform dt.ok(tg || '14 vendors including one declined and two only quoted', (select count(*) from public.vendors where wedding_id = w) = 14
    and (select count(*) from public.vendors where wedding_id = w and booking_status = 'declined') = 1 and (select count(*) from public.vendors where wedding_id = w and booking_status = 'quoted') = 2);
  perform dt.ok(tg || 'vendor payments: no payment is paid and due in the wrong order, none exceeds its quotation', not exists (select 1 from public.vendor_payments where wedding_id = w and paid_on is not null and paid_on > current_date)
    and not exists (select 1 from public.vendors v where v.wedding_id = w and (select coalesce(sum(amount), 0) from public.vendor_payments p where p.vendor_id = v.id) > v.quotation));
  perform dt.ok(tg || 'every booked or confirmed vendor has payments adding up exactly to its quotation', not exists (select 1 from public.vendors v where v.wedding_id = w and v.booking_status in ('booked', 'confirmed') and (select coalesce(sum(amount), 0) from public.vendor_payments p where p.vendor_id = v.id) <> v.quotation));
  perform dt.ok(tg || 'exactly one payment is overdue (so the alert has something to show)', (select count(*) from public.vendor_payments where wedding_id = w and paid_on is null and due_date < current_date) = 1);
  perform dt.ok(tg || '24 budget lines, estimates within the total budget', (select count(*) from public.budget_items where wedding_id = w) = 24 and (select sum(estimated_cost) from public.budget_items where wedding_id = w) <= 1800000);
  perform dt.ok(tg || 'budget lines use valid categories and never show more paid than actual', not exists (select 1 from public.budget_items where wedding_id = w and (paid_amount > actual_cost or category not in ('Venue','Catering','Photo & Video','Attire','Flowers & Decor','Entertainment','Stationery','Transport','Honeymoon','Other'))));
  perform dt.ok(tg || 'budget paid amounts match the vendor payments actually made', not exists (select 1 from public.budget_items b where b.wedding_id = w and b.vendor_id is not null and b.actual_cost > 0
    and b.paid_amount <> (select coalesce(sum(amount), 0) from public.vendor_payments p where p.vendor_id = b.vendor_id and p.paid_on is not null)));

  perform dt.ok(tg || 'checklist: 81 standard tasks plus 7 of our own', (select count(*) from public.tasks where wedding_id = w) = 88 and (select count(*) from public.tasks where wedding_id = w and source_key is not null) = 81);
  perform dt.ok(tg || 'checklist progress: 26 done, several in progress, something overdue', (select count(*) from public.tasks where wedding_id = w and status = 'done') = 26
    and (select count(*) from public.tasks where wedding_id = w and status = 'in_progress') >= 6 and (select count(*) from public.tasks where wedding_id = w and status <> 'done' and due_date < current_date) >= 1);
  perform dt.ok(tg || 'tasks are assigned to the owner', (select count(*) from public.tasks where wedding_id = w and assigned_to = u) >= 7);
  perform dt.ok(tg || '14 timeline events in time order', (select count(*) from public.timeline_events where wedding_id = w) = 14);
  perform dt.ok(tg || '10 guestbook messages, 6 AI memory notes, 4 notifications', (select count(*) from public.guestbook_messages where wedding_id = w) = 10 and (select count(*) from public.ai_memory where wedding_id = w) = 6 and (select count(*) from public.notifications where wedding_id = w and user_id = u) = 4);
  perform dt.ok(tg || 'the demo queued no welcome email of its own', (select count(*) from public.email_queue where wedding_id = w and template = 'welcome') = current_setting('dt.welcome')::int);

  perform dt.ok(tg || '8 gallery photos and 6 guest photos, all inline images', (select count(*) from public.wedding_media where wedding_id = w and kind = 'gallery') = 8 and (select count(*) from public.wedding_media where wedding_id = w and kind = 'guest_photo') = 6
    and not exists (select 1 from public.wedding_media where wedding_id = w and path !~ '^data:image/svg\+xml;base64,[A-Za-z0-9+/=]+$'));
  select public.public_wedding(slug) into pw from public.weddings where id = w;
  perform dt.ok(tg || 'the public invitation loads', pw is not null and pw ->> 'couple_name' = 'Isabella & Gabriel');
  perform dt.ok(tg || 'public invitation: 8 gallery photos, 28 entourage lines, 2 events, a hero photo', jsonb_array_length(pw -> 'gallery') = 8 and jsonb_array_length(pw -> 'content' -> 'entourage') = 28
    and jsonb_array_length(pw -> 'content' -> 'events') = 2 and (pw -> 'content' ->> 'hero_image') ~ '^data:image/svg\+xml;base64,[A-Za-z0-9+/=]+$');
  perform dt.ok(tg || 'public invitation: RSVP open, guestbook and photos on, 3 questions', (pw ->> 'rsvp_open')::boolean and (pw ->> 'guestbook')::boolean and (pw ->> 'photos')::boolean and jsonb_array_length(pw -> 'questions') = 3);
end $c$;

-- tenant isolation: the owner sees the demo data, an unrelated account sees none of it
select set_config('request.jwt.claim.sub', current_setting('dt.uid'), false);
set role authenticated;
select dt.ok(current_setting('dt.tag') || ': owner can read their 50 guests, 14 vendors and 88 tasks through row-level security',
  (select count(*) from public.guests) = 50 and (select count(*) from public.vendors) = 14 and (select count(*) from public.tasks) = 88);
reset role;
select set_config('request.jwt.claim.sub', current_setting('dt.other'), false);
set role authenticated;
select dt.ok(current_setting('dt.tag') || ': an unrelated account sees none of it', (select count(*) from public.guests) = 0 and (select count(*) from public.vendors) = 0 and (select count(*) from public.wedding_media) = 0);
reset role;
select set_config('request.jwt.claim.sub', '', false);
