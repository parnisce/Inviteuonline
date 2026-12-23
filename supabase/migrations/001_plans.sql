-- EverAfter · Phase 1 · subscription plans (public pricing source of truth)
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
