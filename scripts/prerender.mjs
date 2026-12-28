// Runs after `vite build`. Writes real HTML (title, description, canonical, share tags, structured data and the
// page's actual text) for every public page, plus sitemap.xml, robots.txt and llms.txt.
//
// Why: the site is a single-page app, so the raw HTML of every address used to be an empty shell. Google runs
// JavaScript, but most AI crawlers and link-preview bots do not. With this step they read the same content a
// visitor sees. The app replaces this static block the moment it loads.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_URL, FAQS, FEATURES, SITE_NAME, STEPS, TAGLINE, PAGES, jsonLdFor, pageFor, templatePath, indexablePaths } from '../src/data/seo.js'
import { buildLegal, LEGAL_UPDATED } from '../src/data/legal.js'
import { TEMPLATE_LIST } from '../src/data/templates.js'

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const env = process.env
const URL_ = (env.VITE_SITE_URL || DEFAULT_URL).replace(/\/$/, '')
const site = { company: env.VITE_COMPANY_NAME || SITE_NAME, contactEmail: (env.VITE_CONTACT_EMAIL || '').trim() }
const sameAs = [env.VITE_SOCIAL_INSTAGRAM, env.VITE_SOCIAL_FACEBOOK, env.VITE_SOCIAL_PINTEREST].filter((h) => /^https:\/\//.test(h || ''))
const today = new Date().toISOString().slice(0, 10)

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const ld = (o) => JSON.stringify(o).replace(/</g, '\\u003c')

const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
if (!shell.includes('<!--seo-head-->') || !shell.includes('<div id="root"></div>')) throw new Error('prerender: index.html is missing the <!--seo-head--> marker or the empty root element')

const HERO = 'From wedding checklists and budgets to digital invitations, online RSVPs, and QR check-in, EverAfter makes wedding planning simple and joyful.'

const faqHtml = () => `<h2>Questions, answered.</h2>${FAQS.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}`
const templatesList = () => `<ul>${TEMPLATE_LIST.map((t) => `<li><a href="${templatePath(t)}">${esc(t.name)}</a>: ${esc(t.style)}, ${esc(t.colour.toLowerCase())}. ${esc(t.blurb)}</li>`).join('')}</ul>`

const bodies = {
  '/': () => `<h1>${esc(TAGLINE)}</h1><p>${esc(HERO)}</p>
<p><a href="/register">Start Free Trial</a> · <a href="/pricing">Explore Plans</a></p>
<h2>Everything You Need for Your Big Day.</h2><ul>${FEATURES.map(([t, b]) => `<li><strong>${esc(t)}</strong>: ${esc(b)}</li>`).join('')}</ul>
<h2>How it works</h2><ol>${STEPS.map(([t, b]) => `<li><strong>${esc(t)}</strong>: ${esc(b)}</li>`).join('')}</ol>
<h2>Invitation templates</h2><p>Pick from ${TEMPLATE_LIST.length} designs, or design your own. <a href="/templates">See every template</a>.</p>
<h2>Plans</h2><p>Choose Basic, Pro or Premium, billed monthly or annually. Current prices are on the <a href="/pricing">pricing page</a>.</p>
${faqHtml()}`,
  '/pricing': () => `<h1>Simple plans for every wedding.</h1><p>Choose Basic, Pro or Premium, billed monthly or annually in Philippine pesos. Prices and what each plan includes are shown on this page.</p>${faqHtml()}`,
  '/templates': () => `<h1>Invitation Template Gallery</h1><p>${esc(PAGES['/templates'].description)} Every template has a live demo.</p>${templatesList()}`,
}
for (const k of ['terms', 'privacy']) {
  bodies[`/${k}`] = () => {
    const d = buildLegal(k, site)
    return `<h1>${esc(d.title)}</h1><p>Last updated ${esc(LEGAL_UPDATED)}</p><p>${esc(d.intro)}</p>${d.sections.map(([h, ps], i) => `<h2>${i + 1}. ${esc(h)}</h2>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')}`
  }
}
for (const t of TEMPLATE_LIST) {
  bodies[templatePath(t)] = () => `<h1>${esc(t.name)} wedding invitation template</h1><p>${esc(pageFor(templatePath(t)).description)}</p>
<p>${esc(t.blurb)} Style: ${esc(t.style)}. Colour: ${esc(t.colour)}. Season: ${esc(t.season)}.</p>
<p><a href="${templatePath(t)}">Open the live demo</a> · <a href="/templates">All templates</a> · <a href="/register">Start your free trial</a></p>`
}

const wrap = (p, inner) => `<div id="seo-static" data-path="${p}" style="max-width:46rem;margin:0 auto;padding:2.5rem 1.25rem;font:16px/1.65 Georgia,serif;color:#102F26;background:#F8F5EE">
<nav aria-label="Main"><a href="/">${SITE_NAME}</a> · <a href="/#features">Features</a> · <a href="/templates">Templates</a> · <a href="/pricing">Pricing</a> · <a href="/login">Log in</a> · <a href="/register">Start free trial</a></nav>
<main>${inner}</main>
<footer><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a>${site.contactEmail ? ` · <a href="mailto:${esc(site.contactEmail)}">Contact</a>` : ''}</footer>
</div><script src="/seo-guard.js"></script>`

const verification = [['google-site-verification', env.VITE_GOOGLE_SITE_VERIFICATION], ['msvalidate.01', env.VITE_BING_SITE_VERIFICATION]]
  .filter(([, v]) => v).map(([n, v]) => `<meta name="${n}" content="${esc(v)}" />`).join('\n    ')

function head(p, page) {
  const u = `${URL_}${p}`
  const graph = jsonLdFor(p, { url: URL_, sameAs })
  return `<meta name="description" content="${esc(page.description)}" />
    <link rel="canonical" href="${u}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${esc(page.title)}" />
    <meta property="og:description" content="${esc(page.description)}" />
    <meta property="og:url" content="${u}" />
    <meta property="og:image" content="${URL_}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(page.title)}" />
    <meta name="twitter:description" content="${esc(page.description)}" />
    <meta name="twitter:image" content="${URL_}/og-image.png" />
    ${verification}
    <script type="application/ld+json" id="ld-json">${ld({ '@context': 'https://schema.org', '@graph': graph })}</script>`
}

const written = []
for (const p of indexablePaths()) {
  const page = pageFor(p)
  const html = shell
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`)
    .replace('<!--seo-head-->', head(p, page))
    .replace('<div id="root"></div>', `<div id="root">${wrap(p, bodies[p]())}</div>`)
  const file = p === '/' ? 'index.html' : `${p.slice(1)}.html` // /pricing -> pricing.html, served at /pricing
  fs.mkdirSync(path.dirname(path.join(dist, file)), { recursive: true })
  fs.writeFileSync(path.join(dist, file), html)
  written.push(file)
}

// ---- sitemap, robots, llms.txt ------------------------------------------------------------------------------
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexablePaths().map((p) => `  <url><loc>${URL_}${p === '/' ? '/' : p}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`)

fs.writeFileSync(path.join(dist, 'robots.txt'), `# Public pages are open to search engines and AI answer engines. Private areas and couples' invitations are not.
User-agent: *
Allow: /
Disallow: /app
Disallow: /admin
Disallow: /checkin
Disallow: /coordinator
Disallow: /auth/
Disallow: /login
Disallow: /register
Disallow: /forgot-password
Disallow: /reset-password

# AI answer engines (explicitly welcome so ${SITE_NAME} can be cited in answers)
User-agent: OAI-SearchBot
Allow: /
User-agent: ChatGPT-User
Allow: /
User-agent: PerplexityBot
Allow: /
User-agent: Claude-SearchBot
Allow: /
User-agent: Claude-User
Allow: /
User-agent: Google-Extended
Allow: /

Sitemap: ${URL_}/sitemap.xml
`)

fs.writeFileSync(path.join(dist, 'llms.txt'), `# ${SITE_NAME}

> ${SITE_NAME} is an all-in-one wedding planning platform. Couples organize their checklist, budget, guests and vendors, publish a digital wedding invitation with online RSVP, and run QR check-in on the wedding day. Guests reply without creating an account.

## Pages
- [Home](${URL_}/): what ${SITE_NAME} does and how it works
- [Pricing](${URL_}/pricing): plans for couples, billed monthly or annually in Philippine pesos
- [Invitation templates](${URL_}/templates): ${TEMPLATE_LIST.length} digital invitation designs, each with a live demo
- [Terms and Conditions](${URL_}/terms)
- [Privacy Policy](${URL_}/privacy)

## What it does
${FEATURES.map(([t, b]) => `- ${t}: ${b}`).join('\n')}

## How it works
${STEPS.map(([t, b], i) => `${i + 1}. ${t}: ${b}`).join('\n')}

## Frequently asked questions
${FAQS.map(([q, a]) => `**${q}**\n${a}`).join('\n\n')}

## Invitation templates
${TEMPLATE_LIST.map((t) => `- [${t.name}](${URL_}${templatePath(t)}): ${t.style}, ${t.colour.toLowerCase()}. ${t.blurb}`).join('\n')}
`)

console.log(`prerender: wrote ${written.length} pages + sitemap.xml, robots.txt, llms.txt for ${URL_}`)
