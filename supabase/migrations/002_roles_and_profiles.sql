-- EverAfter · Phase 2 · roles + profile names. Safe to re-run.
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
