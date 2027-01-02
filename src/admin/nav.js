// The admin sidebar, grouped by what the person is trying to do. Each item: [path under /admin, label, icon, key in admin_attention() for its badge].
export const GROUPS = [
  { items: [['', 'Dashboard', 'dashboard']] },
  { label: 'Inbox', items: [['inquiries', 'Inquiries', 'inquiries', 'new_inquiries'], ['support', 'Support tickets', 'support', 'open_tickets']] },
  { label: 'People', items: [['users', 'All users', 'users'], ['clients', 'Couples', 'couples'], ['weddings', 'Weddings', 'weddings']] },
  { label: 'Revenue', items: [['subscriptions', 'Subscriptions', 'subscriptions', 'past_due'], ['payments', 'Payments', 'payments'], ['plans', 'Plans & pricing', 'plans'], ['promotions', 'Promo codes', 'promos']] },
  { label: 'Content', collapsed: true, items: [['templates', 'Invitation templates', 'templates'], ['announcements', 'Announcements', 'announcements']] },
  { label: 'Insights', items: [['analytics', 'Reports & analytics', 'reports'], ['activity-logs', 'Activity log', 'activity']] },
  { label: 'System', collapsed: true, items: [['ai', 'AI management', 'ai'], ['storage', 'Storage', 'storage'], ['system', 'System check', 'settings'], ['features', 'Features & limits', 'features'], ['settings', 'Platform settings', 'settings']] },
]

export const ITEMS = GROUPS.flatMap((g) => g.items)

/** Title for the top bar from the current address. */
export function titleFor(pathname) {
  const rest = pathname.replace(/^\/admin\/?/, '').split('/')[0]
  if (rest === 'clients' && pathname.split('/').length > 3) return 'Couple'
  return ITEMS.find(([to]) => to === rest)?.[1] ?? 'Admin'
}
