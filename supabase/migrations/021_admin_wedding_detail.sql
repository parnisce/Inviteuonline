-- Nuptera · 021 · one wedding's details for the admin "Weddings" page.
-- Returns the wedding, its owner and team, subscription, website settings and TOTALS for guests, checklist, budget,
-- vendors, timeline, seating and guestbook. It returns no guest names, contact details, RSVP messages, vendor names,
-- notes or message text: a super admin can monitor a wedding without reading the couple's private content.
-- Super admin only, checked inside the function. Run after 020. Safe to re-run.
create or replace function public.admin_wedding_detail(p_wedding uuid) returns jsonb
language plpgsql security definer stable set search_path = '' as $$
declare w public.weddings;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into w from public.weddings where id = p_wedding;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'wedding', to_jsonb(w),
    'owner', (select jsonb_build_object('id', p.id, 'name', p.full_name, 'email', p.email) from public.profiles p where p.id = w.owner_id),
    'subscription', (select jsonb_build_object('plan_id', s.plan_id, 'status', s.status, 'billing_period', s.billing_period, 'trial_ends_at', s.trial_ends_at,
                                               'current_period_end', s.current_period_end, 'cancelled_at', s.cancelled_at, 'discount_percent', s.discount_percent)
                     from public.subscriptions s where s.user_id = w.owner_id),
    'website', (select jsonb_build_object('template', ws.template, 'rsvp_enabled', ws.rsvp_enabled, 'rsvp_deadline', ws.rsvp_deadline, 'is_published', ws.is_published, 'updated_at', ws.updated_at)
                from public.wedding_websites ws where ws.wedding_id = w.id),
    'team', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'name', p.full_name, 'email', p.email, 'joined', m.created_at) order by m.created_at)
                      from public.wedding_members m left join public.profiles p on p.id = m.user_id where m.wedding_id = w.id), '[]'::jsonb),
    'guests', (select jsonb_build_object(
                 'total', count(*),
                 'invited', count(*) filter (where g.invitation_status = 'sent'),
                 'attending', count(*) filter (where g.rsvp_status = 'attending'),
                 'declined', count(*) filter (where g.rsvp_status = 'declined'),
                 'pending', count(*) filter (where g.rsvp_status = 'pending'),
                 'headcount', coalesce(sum(g.attending_count) filter (where g.rsvp_status = 'attending'), 0))
               from public.guests g where g.wedding_id = w.id),
    'tasks', (select jsonb_build_object(
                'total', count(*),
                'done', count(*) filter (where t.status = 'done'),
                'in_progress', count(*) filter (where t.status = 'in_progress'),
                'overdue', count(*) filter (where t.status <> 'done' and t.due_date < current_date))
              from public.tasks t where t.wedding_id = w.id),
    'budget', (select jsonb_build_object(
                 'total_budget', w.total_budget,
                 'items', count(*),
                 'estimated', coalesce(sum(b.estimated_cost), 0),
                 'actual', coalesce(sum(b.actual_cost), 0),
                 'paid', coalesce(sum(b.paid_amount), 0))
               from public.budget_items b where b.wedding_id = w.id),
    'vendors', (select jsonb_build_object(
                  'total', count(*),
                  'booked', count(*) filter (where v.booking_status in ('booked', 'confirmed')))
                from public.vendors v where v.wedding_id = w.id),
    'timeline_events', (select count(*) from public.timeline_events e where e.wedding_id = w.id),
    'seating_tables',  (select count(*) from public.seating_tables s where s.wedding_id = w.id),
    'guestbook_messages', (select count(*) from public.guestbook_messages gm where gm.wedding_id = w.id)
  );
end; $$;
revoke all on function public.admin_wedding_detail(uuid) from public, anon;
grant execute on function public.admin_wedding_detail(uuid) to authenticated;
