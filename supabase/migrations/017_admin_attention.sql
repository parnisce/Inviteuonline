-- 017: one small report for the admin dashboard and sidebar badges: what needs a human right now.
-- Counts only (no personal data). Super admin only, checked inside the function.
create or replace function public.admin_attention() returns jsonb
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'new_inquiries',  (select count(*) from public.contact_inquiries where status = 'new'),
    'open_tickets',   (select count(*) from public.support_tickets where status in ('open', 'pending')),
    'past_due',       (select count(*) from public.subscriptions where status = 'past_due'),
    'trials_ending',  (select count(*) from public.subscriptions where status = 'trialing' and trial_ends_at between now() and now() + interval '7 days'),
    'unverified',     (select count(*) from auth.users where email_confirmed_at is null and created_at < now() - interval '2 days')
  );
end; $$;
revoke all on function public.admin_attention() from public, anon;
grant execute on function public.admin_attention() to authenticated;
