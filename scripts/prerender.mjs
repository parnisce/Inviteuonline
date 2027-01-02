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
import { aboutLead, aboutSections } from '../src/data/about.js'
import { cleanCompany, cleanEmail, cleanToken, ignoredSettings } from '../src/data/siteEnv.js'

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')
const env = process.env
const URL_ = (env.VITE_SITE_URL || DEFAULT_URL).replace(/\/$/, '')
const site = { company: cleanCompany(env.VITE_COMPANY_NAME) || SITE_NAME, contactEmail: cleanEmail(env.VITE_CONTACT_EMAIL), analytics: Boolean(cleanToken(env.VITE_CF_ANALYTICS_TOKEN)) }
const ignored = ignoredSettings(env)
if (ignored.length) console.warn(`prerender: WARNING ignored an invalid or old-brand value for ${ignored.join(', ')}. Fix it in the Cloudflare Pages variables.`)
const sameAs = [env.VITE_SOCIAL_INSTAGRAM, env.VITE_SOCIAL_FACEBOOK, env.VITE_SOCIAL_PINTEREST].filter((h) => /^https:\/\//.test(h || ''))
const today = new Date().toISOString().slice(0, 10)

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const ld = (o) => JSON.stringify(o).replace(/</g, '\\u003c')

// Current plans, read from the public plans table at build time (the same rows the pricing page shows).
// If the database cannot be reached the AI files simply point at /pricing instead of listing prices.
async function fetchPlans() {
  try {
    const src = fs.readFileSync(path.resolve(dist, '../src/lib/supabase.js'), 'utf8')
    const base = env.VITE_SUPABASE_URL || src.match(/'(https:\/\/[a-z0-9]+\.supabase\.co)'/)?.[1]
    const key = env.VITE_SUPABASE_PUBLISHABLE_KEY || src.match(/'(sb_publishable_[A-Za-z0-9_-]+)'/)?.[1]
    const r = await fetch(`${base}/rest/v1/plans?select=*&is_active=eq.true&order=sort_order`, { headers: { apikey: key }, signal: AbortSignal.timeout(10000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const rows = await r.json()
    return Array.isArray(rows) && rows.length ? rows : null
  } catch (e) {
    console.warn(`prerender: could not read plans (${e.message}); AI files will link to /pricing instead of listing prices`)
    return null
  }
}
const plans = await fetchPlans()

const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8')
if (!shell.includes('<!--seo-head-->') || !shell.includes('<div id="root"></div>')) throw new Error('prerender: index.html is missing the <!--seo-head--> marker or the empty root element')

const HERO = 'From wedding checklists and budgets to digital invitations, online RSVPs, and QR check-in, Nuptera makes wedding planning simple and joyful.'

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
  '/about': () => `<h1>About Nuptera</h1><p>${esc(aboutLead(site))}</p>${aboutSections(site).map((x) => `<h2>${esc(x.h)}</h2>${(x.ul ? `<ul>${x.ul.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : '')}${(x.p || []).map((t) => `<p>${esc(t)}</p>`).join('')}`).join('')}<h2>How it works</h2><ol>${STEPS.map(([t, b]) => `<li><strong>${esc(t)}</strong>: ${esc(b)}</li>`).join('')}</ol>`,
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
    <link rel="alternate" type="text/plain" href="/llms.txt" title="Plain-text summary of Nuptera for AI tools" />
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

const peso = (n) => `₱${Number(n).toLocaleString('en-PH')}`
const planBlock = (p, byId) => {
  const parent = p.inherits_from ? byId[p.inherits_from] : null
  const lines = [`### ${p.name}${p.is_recommended ? ' (recommended)' : ''}`, `${p.tagline || ''}`.trim(),
    `- Price: ${peso(p.monthly_price)} per month, or ${peso(p.annual_price)} per year (${p.currency || 'PHP'}).`,
    `- Guests: ${p.guest_limit ? `up to ${p.guest_limit}` : 'unlimited'}.`]
  if (p.storage_limit_mb) lines.push(`- Storage: ${p.storage_limit_mb >= 1000 ? `${p.storage_limit_mb / 1000} GB` : `${p.storage_limit_mb} MB`}.`)
  if (p.collaborator_limit) lines.push(`- Team members: up to ${p.collaborator_limit}.`)
  if (p.trial_days) lines.push(`- Free trial: ${p.trial_days} days.`)
  lines.push(`- ${parent ? `Everything in ${parent.name}, plus` : 'Includes'}: ${(p.features || []).join('; ')}.`)
  return lines.filter(Boolean).join('\n')
}
const plansSection = () => {
  if (!plans) return `Plans are Basic, Pro and Premium, billed monthly or annually in Philippine pesos. Current prices and what each plan includes: ${URL_}/pricing`
  const byId = Object.fromEntries(plans.map((p) => [p.id, p]))
  return plans.map((p) => planBlock(p, byId)).join('\n\n')
}

const aboutText = () => `${aboutLead(site)}\n\n${aboutSections(site).map((x) => `### ${x.h}\n${x.ul ? `${x.ul.map((i) => `- ${i}`).join('\n')}${x.p?.length ? '\n\n' : ''}` : ''}${(x.p || []).join('\n\n')}`).join('\n\n')}`

const summary = `${SITE_NAME} is an all-in-one wedding planning platform. Couples organize their checklist, budget, guests and vendors, publish a digital wedding invitation with online RSVP, and run QR check-in on the wedding day. Guests reply without creating an account.`

fs.writeFileSync(path.join(dist, 'llms.txt'), `# ${SITE_NAME}

> ${summary}

Facts: product name ${SITE_NAME}; category wedding planner and digital wedding invitation software; language English; prices in Philippine pesos (PHP); website ${URL_}/.${site.contactEmail ? ` Contact: ${site.contactEmail}.` : ''}
Everything on this site, in one file: ${URL_}/llms-full.txt

## Pages
- [Home](${URL_}/): what ${SITE_NAME} does and how it works
- [About](${URL_}/about): who it is for and what it does
- [Pricing](${URL_}/pricing): plans for couples, billed monthly or annually
- [Invitation templates](${URL_}/templates): ${TEMPLATE_LIST.length} digital invitation designs, each with a live demo
- [Terms and Conditions](${URL_}/terms)
- [Privacy Policy](${URL_}/privacy)
- [Full reference for AI tools](${URL_}/llms-full.txt)

## What it does
${FEATURES.map(([t, b]) => `- ${t}: ${b}`).join('\n')}

## Plans
${plans ? plans.map((p) => `- ${p.name}: ${peso(p.monthly_price)}/month or ${peso(p.annual_price)}/year. ${p.tagline || ''}`.trim()).join('\n') : `- See ${URL_}/pricing`}

## How it works
${STEPS.map(([t, b], i) => `${i + 1}. ${t}: ${b}`).join('\n')}

## Frequently asked questions
${FAQS.map(([q, a]) => `**${q}**\n${a}`).join('\n\n')}

## Invitation templates
${TEMPLATE_LIST.map((t) => `- [${t.name}](${URL_}${templatePath(t)}): ${t.style}, ${t.colour.toLowerCase()}. ${t.blurb}`).join('\n')}
`)

const legalText = (k) => { const d = buildLegal(k, site); return `## ${d.title}\nLast updated ${LEGAL_UPDATED}\n\n${d.intro}\n\n${d.sections.map(([h, ps], i) => `### ${i + 1}. ${h}\n${ps.join('\n\n')}`).join('\n\n')}` }

fs.writeFileSync(path.join(dist, 'llms-full.txt'), `# ${SITE_NAME}: full reference

> ${summary}

This file holds the complete public information about ${SITE_NAME} in plain text, generated when the site was last built (${today}). Prices are read from the plans table at that time.
Website: ${URL_}/ · Language: English · Currency: Philippine peso (PHP)${site.contactEmail ? ` · Contact: ${site.contactEmail}` : ''}
Short version: ${URL_}/llms.txt

## About ${SITE_NAME}
${aboutText()}

## Features
${FEATURES.map(([t, b]) => `- ${t}: ${b}`).join('\n')}

## How it works
${STEPS.map(([t, b], i) => `${i + 1}. ${t}: ${b}`).join('\n')}

## Plans and pricing
Billed monthly or annually. New accounts start with a free trial. You can upgrade, downgrade or cancel at any time, and your wedding data is kept if a subscription ends.

${plansSection()}

## Frequently asked questions
${FAQS.map(([q, a]) => `**${q}**\n${a}`).join('\n\n')}

## Invitation templates (${TEMPLATE_LIST.length})
Each template has a live demo at ${URL_}/templates/preview/<id>.
${TEMPLATE_LIST.map((t) => `- ${t.name} (${URL_}${templatePath(t)}): ${t.style}; ${t.colour.toLowerCase()}; ${t.season.toLowerCase()}. ${t.blurb}`).join('\n')}

${legalText('terms')}

${legalText('privacy')}
`)

console.log(`prerender: wrote ${written.length} pages + sitemap.xml, robots.txt, llms.txt, llms-full.txt for ${URL_}${plans ? ` (${plans.length} plans read from the database)` : ' (no plan data)'}`)
