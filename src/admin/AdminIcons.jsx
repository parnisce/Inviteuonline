// Small line icons for the admin sidebar and top bar (24x24, drawn with the current text colour).
const P = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  inquiries: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  support: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /><path d="m5.600 5.600 3.900 3.900m5 5 3.900 3.900m0-12.800-3.900 3.900m-5 5-3.900 3.900" /></>,
  users: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c.600-3.500 3.200-5.500 6.500-5.500s5.900 2 6.500 5.500" /><path d="M16 4.700a3.500 3.500 0 0 1 0 6.600M18 14.800c1.800.7 3 2.400 3.500 5.200" /></>,
  couples: <path d="M12 20S4 15 4 9.500C4 6.500 6.200 4.500 8.700 4.500c1.400 0 2.700.7 3.300 2 .6-1.300 1.900-2 3.300-2C17.800 4.500 20 6.500 20 9.500 20 15 12 20 12 20Z" />,
  weddings: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
  subscriptions: <><rect x="2.500" y="5" width="19" height="14" rx="2" /><path d="M2.500 10h19M6 15h4" /></>,
  payments: <><circle cx="12" cy="12" r="9" /><path d="M14.800 9.200C14.300 8.300 13.300 7.800 12 7.800c-1.700 0-2.800.8-2.800 2 0 3 5.800 1.200 5.800 4.200 0 1.200-1.200 2.200-3 2.200-1.400 0-2.500-.5-3-1.500M12 6v1.800M12 16.200V18" /></>,
  plans: <><path d="M20.600 13.400 13.400 20.600a2 2 0 0 1-2.800 0L3 13V4a1 1 0 0 1 1-1h9l7.600 7.600a2 2 0 0 1 0 2.800Z" /><circle cx="7.500" cy="7.500" r="1.200" /></>,
  promos: <><rect x="3" y="9" width="18" height="12" rx="1.500" /><path d="M3 13h18M12 9v12M12 9c-1-4-5.500-4-5.500-1.500S10 9 12 9Zm0 0c1-4 5.500-4 5.500-1.500S14 9 12 9Z" /></>,
  templates: <><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 9v12" /></>,
  announcements: <><path d="M3 10v4a1 1 0 0 0 1 1h2l8 4V5L6 9H4a1 1 0 0 0-1 1Z" /><path d="M18 9.500a3.500 3.500 0 0 1 0 5" /></>,
  reports: <path d="M4 20V11M10 20V4M16 20v-8M21 20H3" />,
  activity: <path d="M8 6h13M8 12h13M8 18h13M3.500 6h.01M3.500 12h.01M3.500 18h.01" />,
  ai: <><path d="m12 3 1.800 5.200L19 10l-5.200 1.800L12 17l-1.800-5.200L5 10l5.200-1.800L12 3Z" /><path d="M19 16v4M17 18h4" /></>,
  storage: <><ellipse cx="12" cy="5.500" rx="8" ry="2.800" /><path d="M4 5.500v13c0 1.500 3.600 2.800 8 2.800s8-1.300 8-2.800v-13M4 12c0 1.500 3.600 2.800 8 2.800s8-1.300 8-2.800" /></>,
  features: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100" /></>,
  search: <><circle cx="11" cy="11" r="6.500" /><path d="m20 20-4.200-4.200" /></>,
  bell: <><path d="M6 9a6 6 0 0 1 12 0c0 6 2.500 7.500 2.500 7.500h-17S6 15 6 9Z" /><path d="M10 20a2 2 0 0 0 4 0" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  download: <><path d="M12 4v11m0 0-4-4m4 4 4-4" /><path d="M4 19h16" /></>,
  arrow: <path d="M5 12h14m0 0-5-5m5 5-5 5" />,
}

export default function AdminIcon({ name, className = 'h-[1.1rem] w-[1.1rem]' }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>
}
