// Public-site settings that belong to the business, not the code. Set them in the host's build variables
// (or .env.local). Anything left empty is simply not shown, so the site never links to a made-up address.
const env = import.meta.env

export const SITE = {
  company: env.VITE_COMPANY_NAME || 'EverAfter',
  contactEmail: (env.VITE_CONTACT_EMAIL || '').trim(),
  social: [['instagram', 'Instagram', env.VITE_SOCIAL_INSTAGRAM], ['facebook', 'Facebook', env.VITE_SOCIAL_FACEBOOK], ['pinterest', 'Pinterest', env.VITE_SOCIAL_PINTEREST]].filter(([, , href]) => /^https:\/\//.test(href || '')),
  // Testimonials are hidden until there are real, consented reviews to show.
  showTestimonials: env.VITE_SHOW_TESTIMONIALS === 'true',
  host: typeof window === 'undefined' ? 'localhost' : window.location.host,
}
