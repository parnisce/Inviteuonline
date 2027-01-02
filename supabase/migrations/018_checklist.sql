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
