// Everything search engines and AI answer engines should know about the public pages, in one plain module.
// The app (src/lib/useSeo.js) and the build step (scripts/prerender.mjs, which writes static HTML) both read it,
// so what a crawler sees without running JavaScript is the same as what a visitor sees.
import { TEMPLATE_LIST } from './templates.js'

export const SITE_NAME = 'EverAfter'
export const TAGLINE = 'Your Wedding. Beautifully Organized.'
export const DEFAULT_URL = 'https://inviteuonline.pages.dev'

// Mirrors components/landing/Features.jsx and HowItWorks.jsx.
export const FEATURES = [
  ['Wedding Planning', 'Organize your tasks, deadlines, and wedding checklist.'],
  ['Budget Management', 'Track expenses, payments, and your total wedding budget.'],
  ['Guest Management', 'Organize guests, families, and invitation lists.'],
  ['Digital Invitations', 'Create beautiful personalized wedding websites.'],
  ['Online RSVP', 'Collect responses and track guest attendance.'],
  ['QR Check-in', 'Make wedding-day attendance simple and organized.'],
]
export const STEPS = [
  ['Create Your Wedding Workspace', 'Sign up, tell us about your day, and we set up your checklist and budget.'],
  ['Plan Every Detail', 'Track tasks, vendors, guests and spending in one calm place.'],
  ['Share Your Digital Invitations', 'Send one personal link or QR code. Guests RSVP without an account.'],
  ['Celebrate Your Big Day', 'Check guests in with QR, follow your timeline, collect memories.'],
]

// Answer-first: the first sentence of each answer stands on its own, which is what answer engines quote.
export const FAQS = [
  ['What is EverAfter?', 'EverAfter is an all-in-one wedding planning platform: checklist, budget, guest list, digital invitation, online RSVP, QR check-in and more, in one workspace.'],
  ['How do I create a digital wedding invitation with EverAfter?', 'Choose a template, add your names, date, venues, schedule and photos, then publish. You get a personal link and a QR code to share with guests.'],
  ['Can both partners manage the wedding?', 'Yes. Invite your partner (and, on supported plans, family or a coordinator) to your workspace with their own login.'],
  ['Can guests RSVP without creating an account?', 'Yes. Guests open your invitation link or scan your QR code and reply right away. No account or app needed.'],
  ['What can guests do on the invitation?', 'Guests can reply yes or no, add companions you allow, choose meals, note dietary needs, leave a guestbook message, see venue maps, the schedule and the dress code.'],
  ['How do wedding QR codes work?', 'Your invitation has a public QR code that opens your wedding site. On the Premium plan each confirmed guest also gets a unique QR pass that staff scan at the entrance for check-in.'],
  ['Can I customize my invitation?', 'Yes. Choose a template, then edit text, photos, colors, fonts and sections, or design your own card from scratch. Premium adds advanced customization and premium templates.'],
  ['Is there a free trial?', 'Yes. New accounts start with a free trial so you can plan and build your invitation before choosing a plan.'],
  ['Can I change my subscription?', 'You can upgrade, downgrade or cancel at any time from your Subscription page.'],
  ['What happens after my wedding?', 'Your wedding data is never deleted when a subscription ends. You keep access to export your information.'],
  ['Can my wedding coordinator access the platform?', 'Yes, on the Premium plan you can give your coordinator access to the timeline, guest list and check-in tools.'],
]

export const clip = (s, n = 155) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`)

export const PAGES = {
  '/': {
    title: 'EverAfter · Wedding Planner & Digital Invitations with RSVP',
    description: 'Plan your wedding checklist, budget and guest list, then share a digital invitation with online RSVP and QR check-in. Start a free trial with EverAfter.',
  },
  '/pricing': {
    title: 'Wedding Planner Pricing & Plans · EverAfter',
    description: 'Compare EverAfter plans for wedding planning, digital invitations, online RSVP and QR check-in. Billed monthly or annually in Philippine pesos.',
    parent: 'Pricing',
  },
  '/templates': {
    title: 'Digital Wedding Invitation Templates · EverAfter',
    description: `Browse ${TEMPLATE_LIST.length} digital wedding invitation templates: floral, minimalist, luxury, botanical and more. Customize one, add RSVP and a QR code, and share it online.`,
    parent: 'Templates',
  },
  '/about': {
    title: 'About EverAfter · Wedding Planning & Digital Invitations',
    description: 'What EverAfter is, who it is for and what it does: wedding checklist, budget, guest list, digital invitations, online RSVP and QR check-in.',
    parent: 'About',
  },
  '/terms': { title: 'Terms and Conditions · EverAfter', description: 'The terms for using EverAfter, the wedding planning and digital invitation platform.', parent: 'Terms and Conditions' },
  '/privacy': { title: 'Privacy Policy · EverAfter', description: 'How EverAfter collects, uses and protects personal information, in line with the Philippine Data Privacy Act.', parent: 'Privacy Policy' },
}

export const templatePath = (t) => `/templates/preview/${t.id}`
export const templatePage = (t) => ({
  title: `${t.name} Wedding Invitation Template · EverAfter`,
  description: clip(`${t.name}: a ${t.style.toLowerCase()} digital wedding invitation template in ${t.colour.toLowerCase()} tones. ${t.blurb} Customize it, add RSVP and a QR code, and share online.`),
  parent: t.name,
})

/** All indexable paths, for the sitemap and the static-HTML step. */
export const indexablePaths = () => [...Object.keys(PAGES), ...TEMPLATE_LIST.map(templatePath)]
export const pageFor = (path) => PAGES[path] ?? (() => { const t = TEMPLATE_LIST.find((x) => templatePath(x) === path); return t ? templatePage(t) : null })()

const faqLd = () => ({ '@type': 'FAQPage', mainEntity: FAQS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })

/** Structured data (schema.org) for a page, as a list of objects. Prices are added at runtime from the plans table. */
export function jsonLdFor(path, { url = DEFAULT_URL, sameAs = [] } = {}) {
  const org = { '@type': 'Organization', '@id': `${url}/#organization`, name: SITE_NAME, url: `${url}/`, logo: { '@type': 'ImageObject', url: `${url}/favicon.svg` }, ...(sameAs.length ? { sameAs } : {}) }
  const crumbs = (name, p) => ({ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${url}/` }, ...(name ? [{ '@type': 'ListItem', position: 2, name, item: `${url}${p}` }] : [])] })
  if (path === '/') {
    return [
      org,
      { '@type': 'WebSite', '@id': `${url}/#website`, url: `${url}/`, name: SITE_NAME, description: PAGES['/'].description, inLanguage: 'en', publisher: { '@id': `${url}/#organization` } },
      { '@type': 'SoftwareApplication', '@id': `${url}/#app`, name: SITE_NAME, url: `${url}/`, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', description: 'A wedding planner with checklist, budget, guest list, digital invitations, online RSVP and QR check-in.', featureList: FEATURES.map(([t]) => t), publisher: { '@id': `${url}/#organization` } },
      faqLd(),
    ]
  }
  const page = pageFor(path)
  if (!page) return []
  if (path === '/pricing') return [crumbs('Pricing', path), faqLd()]
  if (path === '/templates') {
    return [crumbs('Templates', path), { '@type': 'CollectionPage', name: page.title, url: `${url}${path}`, description: page.description, mainEntity: { '@type': 'ItemList', numberOfItems: TEMPLATE_LIST.length, itemListElement: TEMPLATE_LIST.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${url}${templatePath(t)}` })) } }]
  }
  if (path.startsWith('/templates/preview/')) {
    return [{ '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${url}/` }, { '@type': 'ListItem', position: 2, name: 'Templates', item: `${url}/templates` }, { '@type': 'ListItem', position: 3, name: page.parent, item: `${url}${path}` }] }, { '@type': 'WebPage', name: page.title, url: `${url}${path}`, description: page.description, isPartOf: { '@id': `${url}/#website` } }]
  }
  return [crumbs(page.parent, path), { '@type': path === '/about' ? 'AboutPage' : 'WebPage', name: page.title, url: `${url}${path}`, description: page.description, isPartOf: { '@id': `${url}/#website` } }]
}
