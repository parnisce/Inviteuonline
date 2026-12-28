import { useEffect } from 'react'
import { PAGES, SITE_NAME, jsonLdFor, pageFor } from '@/data/seo'
import { SITE } from '@/lib/site'

const meta = (attr, key, content) => {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`)
  if (!content) { el?.remove(); return }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el) }
  el.setAttribute('content', content)
}

/** Sets the title, description, canonical address, share tags, robots rule and structured data of the current page. */
export function applySeo({ title, description, path, noindex = false, jsonLd }) {
  if (title) document.title = title
  const url = path ? `${SITE.url}${path}` : null
  let link = document.head.querySelector('link[rel="canonical"]')
  if (url && !noindex) {
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link) }
    link.href = url
  } else link?.remove()
  meta('name', 'description', noindex ? null : description)
  meta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1')
  meta('property', 'og:title', title); meta('property', 'og:description', description); meta('property', 'og:url', url)
  meta('property', 'og:site_name', SITE_NAME); meta('property', 'og:type', 'website'); meta('property', 'og:image', `${SITE.url}/og-image.png`)
  meta('name', 'twitter:card', 'summary_large_image'); meta('name', 'twitter:title', title); meta('name', 'twitter:description', description); meta('name', 'twitter:image', `${SITE.url}/og-image.png`)
  document.getElementById('ld-json')?.remove()
  if (jsonLd?.length && !noindex) {
    const s = document.createElement('script'); s.type = 'application/ld+json'; s.id = 'ld-json'
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': jsonLd })
    document.head.appendChild(s)
  }
}

/** useSeo('/pricing') for a known page, or useSeo({ title, noindex: true }) for any other. */
export function useSeo(arg) {
  const key = typeof arg === 'string' ? arg : JSON.stringify(arg)
  useEffect(() => {
    if (typeof arg === 'string') {
      const page = PAGES[arg] ?? pageFor(arg)
      if (page) applySeo({ ...page, path: arg, jsonLd: jsonLdFor(arg, { url: SITE.url, sameAs: SITE.social.map((s) => s[2]) }) })
    } else applySeo({ noindex: true, ...arg })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
