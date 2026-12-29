-- 014: guest photo uploads go through short-lived, rate-limited "upload slots".
--
-- Before: the photo bucket accepted an anonymous upload to <wedding id>/guest/<anything> whenever the plan had photo sharing and
-- storage was under the limit. Anyone who knew a wedding id (it is in the public invitation data) could script uploads and fill
-- a couple's storage quota with junk.
--
-- Now a guest must first ask for a slot (request_guest_photo_upload). That call is rate-limited per visitor address and per
-- wedding, refuses when photo sharing is off, storage is full or the wedding already holds its maximum number of guest photos,
-- and returns ONE file name that is valid for 15 minutes. The storage rule only accepts an upload whose name is an open slot, and
-- register_guest_photo consumes the slot, so a slot can never be used twice and a file can never be uploaded without one.

create table if not exists public.guest_upload_slots (
  path       text primary key,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '15 minutes',
  used_at    timestamptz
);
create index if not exists guest_upload_slots_wedding_idx on public.guest_upload_slots (wedding_id, created_at desc);
alter table public.guest_upload_slots enable row level security;
revoke all on public.guest_upload_slots from public, anon, authenticated;       -- reachable only through the functions below

-- Hands out one upload slot. Limits: 10 per visitor address per hour, 200 per wedding per day, 300 guest photos per wedding.
create or replace function public.request_guest_photo_upload(p_slug text) returns text
language plpgsql security definer set search_path = '' as $$
declare w uuid; p text;
begin
  perform public.rate_limit('phs:' || public.client_ip(), 10, 3600);
  perform public.rate_limit('phw:' || left(coalesce(p_slug, ''), 60), 200, 86400);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if not public.storage_within_limit(w) then raise exception 'photos_closed'; end if;
  delete from public.guest_upload_slots where wedding_id = w and expires_at < now() - interval '1 day';   -- tidy up as we go
  if (select count(*) from public.wedding_media where wedding_id = w and kind = 'guest_photo')
   + (select count(*) from public.guest_upload_slots where wedding_id = w and used_at is null and expires_at > now()) >= 300
  then raise exception 'photos_full'; end if;
  p := w::text || '/guest/' || gen_random_uuid()::text || '.jpg';
  insert into public.guest_upload_slots (path, wedding_id) values (p, w);
  return p;
end; $$;
revoke all on function public.request_guest_photo_upload(text) from public;
grant execute on function public.request_guest_photo_upload(text) to anon, authenticated;

-- Used by the storage rule below: is this exact file name an open (unused, unexpired) slot?
create or replace function public.guest_slot_open(p_name text) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from public.guest_upload_slots where path = p_name and used_at is null and expires_at > now());
$$;
revoke all on function public.guest_slot_open(text) from public;
grant execute on function public.guest_slot_open(text) to anon, authenticated;

-- Storage rule: guests may add a file only under an open slot. The old open rule is removed.
drop policy if exists "wm_guest_photo" on storage.objects;
create policy "wm_guest_photo" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'wedding-media' and (storage.foldername(name))[2] = 'guest' and public.guest_slot_open(name)
              and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'photos')
              and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));

-- Registering the photo consumes the slot, so it can be used once.
create or replace function public.register_guest_photo(p_slug text, p_path text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare w uuid; s public.guest_upload_slots;
begin
  perform public.rate_limit('ph:' || public.client_ip() || ':' || left(coalesce(p_slug, ''), 60), 30, 3600);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if split_part(p_path, '/', 1) <> w::text or split_part(p_path, '/', 2) <> 'guest' then raise exception 'invalid_path'; end if;
  select * into s from public.guest_upload_slots where path = p_path and wedding_id = w for update;
  if not found or s.used_at is not null or s.expires_at < now() then raise exception 'invalid_path'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'wedding-media' and name = p_path) then raise exception 'invalid_path'; end if;   -- must reference a real upload
  update public.guest_upload_slots set used_at = now() where path = p_path;
  insert into public.wedding_media (wedding_id, path, kind, uploader_name) values (w, p_path, 'guest_photo', left(coalesce(p_name, ''), 80));
end; $$;
