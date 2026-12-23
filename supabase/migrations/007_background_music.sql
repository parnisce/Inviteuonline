-- EverAfter · 007 · background music for invitations.
-- A separate PUBLIC bucket that accepts audio only. Only the wedding's couple (on a plan with the
-- "invitation" feature, and within their storage limit) can upload or delete; guests cannot upload here.
-- Safe to re-run.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('wedding-audio', 'wedding-audio', true, 15728640,
   array['audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/webm'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = excluded.public;

drop policy if exists "wa_read" on storage.objects;
create policy "wa_read" on storage.objects for select using (bucket_id = 'wedding-audio');

drop policy if exists "wa_couple_write" on storage.objects;
create policy "wa_couple_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'wedding-audio'
    and public.is_couple(public.try_uuid((storage.foldername(name))[1]))
    and public.has_feature(public.try_uuid((storage.foldername(name))[1]), 'invitation')
    and public.storage_within_limit(public.try_uuid((storage.foldername(name))[1])));

drop policy if exists "wa_couple_delete" on storage.objects;
create policy "wa_couple_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'wedding-audio' and public.is_couple(public.try_uuid((storage.foldername(name))[1])));

-- Count audio toward the wedding's storage usage (replaces the 005 version; grants are kept).
create or replace function public.recalc_storage(p_wedding uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.weddings w set storage_bytes = coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o
    where o.bucket_id in ('wedding-media', 'wedding-private', 'wedding-audio') and (storage.foldername(o.name))[1] = w.id::text), 0)
  where p_wedding is null or w.id = p_wedding;
end; $$;
