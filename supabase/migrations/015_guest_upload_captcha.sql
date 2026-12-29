-- 015: the guest photo slot can only be requested through the guest-photo-slot Edge Function, which checks the
-- Cloudflare Turnstile CAPTCHA first. Before this, a script could call request_guest_photo_upload straight from the browser
-- and skip any widget on the page. Now only the service role can run it, so the CAPTCHA cannot be skipped.
-- The function receives the visitor's address from the Edge Function (from the request headers), because a call from the
-- Edge Function carries the function's own headers, not the guest's.

drop function if exists public.request_guest_photo_upload(text);

create or replace function public.request_guest_photo_upload(p_slug text, p_ip text) returns text
language plpgsql security definer set search_path = '' as $$
declare w uuid; p text;
begin
  perform public.rate_limit('phs:' || coalesce(nullif(left(trim(coalesce(p_ip, '')), 64), ''), 'unknown'), 10, 3600);
  perform public.rate_limit('phw:' || left(coalesce(p_slug, ''), 60), 200, 86400);
  select id into w from public.weddings where slug = p_slug and status = 'active';
  if w is null or not public.has_feature(w, 'photos') then raise exception 'photos_closed'; end if;
  if not public.storage_within_limit(w) then raise exception 'photos_closed'; end if;
  delete from public.guest_upload_slots where wedding_id = w and expires_at < now() - interval '1 day';
  if (select count(*) from public.wedding_media where wedding_id = w and kind = 'guest_photo')
   + (select count(*) from public.guest_upload_slots where wedding_id = w and used_at is null and expires_at > now()) >= 300
  then raise exception 'photos_full'; end if;
  p := w::text || '/guest/' || gen_random_uuid()::text || '.jpg';
  insert into public.guest_upload_slots (path, wedding_id) values (p, w);
  return p;
end; $$;
revoke all on function public.request_guest_photo_upload(text, text) from public, anon, authenticated;
grant execute on function public.request_guest_photo_upload(text, text) to service_role;
