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
