-- EverAfter · fix: create_wedding failed with 'column reference "slug" is ambiguous'.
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
