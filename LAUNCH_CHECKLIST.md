# Nuptera — soft-launch checklist

Live site: https://inviteuonline.pages.dev · Supabase project: `synieoxljnlnzctwvash`
Audit date: 2026-12-29. "Checked" means I ran it; "You" means it needs your Supabase, Cloudflare or provider accounts.

## 1. Must do before inviting anyone

| # | Item | Why |
|---|------|-----|
| 1 | **Make sure email verification is ON.** Supabase → Authentication → Providers → Email → enable **Confirm email**, then check it by registering with a new address. | Without it anyone can register with an address they do not own. |
| 2 | **Delete any test accounts** you created for testing, especially the test Super Admin:<br>`delete from auth.users where email in ('admin.test@example.com','couple.test@example.com');` | A test admin with a weak password must not exist on a live site. If you ran the demo wedding script, delete that wedding too (`DEPLOYMENT.md`, "Demo data"). |
| 3 | **Make your real account the Super Admin** (SQL at the bottom of `002_roles_and_profiles.sql`), then log in and confirm `/admin` opens. | Admin is granted only in the database. |
| 4 | **Run migrations 006 and 007** if not done (006 fixes workspace creation, 007 creates the song bucket). Re-running any file is safe. | Onboarding and song upload fail without them. |
| 5 | **Auth redirect URLs.** Authentication → URL Configuration: Site URL `https://inviteuonline.pages.dev`; redirect URLs `https://inviteuonline.pages.dev/**` and `https://*.inviteuonline.pages.dev/**`. | Verification and reset emails link back here. |
| 6 | **Set your business details** as Cloudflare Pages build variables (Settings → Environment variables), then redeploy: `VITE_COMPANY_NAME`, `VITE_CONTACT_EMAIL`, `VITE_SOCIAL_INSTAGRAM` / `_FACEBOOK` / `_PINTEREST` (full `https://` links). | Empty values are hidden, so the footer shows no Contact link until you set an email. Terms and Privacy use the same email. |
| 7 | **Have a lawyer read `/terms` and `/privacy`.** They are written for this product and the Philippine Data Privacy Act, but they are not legal advice. | You are the one who is bound by them. |
| 8 | **Turn on the CAPTCHA** (Cloudflare Turnstile). The code is built; follow section 7 below. | Stops bots from mass-creating accounts and guessing passwords. |
| 9 | **Custom email sender.** Supabase's built-in email is limited to a few messages an hour. Add SMTP (Resend) under Authentication → SMTP Settings. | Verification emails stop arriving once a few people sign up. |

## 2. Payments and email (skip for a free soft launch)

Checkout stays hidden until `VITE_PAYMENT_PROVIDERS` is set, so you can launch without it and invite people on the free trial.
When ready, follow `DEPLOYMENT.md`: deploy the five edge functions, set secrets (`APP_URL=https://inviteuonline.pages.dev`, test keys first), add the Xendit and Stripe webhooks, schedule the cron, make one test payment end to end, then switch to live keys.

## 3. Do once on a *test* Supabase project, not this one
Run `supabase/tests/security_tests.sql`. It must end with `ALL SECURITY TESTS PASSED`.

## 4. Click-through on the live site (15 minutes)
1. Register a new account in a private window; click the emailed link.
2. Finish onboarding; `/app` shows the countdown, 18 starter tasks and budget categories.
3. Add a guest, a vendor and an expense (pick the vendor: its quotation appears).
4. Invitation → pick a template → upload a hero photo → **Update invitation** → **Publish**.
5. Open the public link on your phone: cover opens, RSVP popup works, guestbook popup works, music button plays.
6. Register a second account: it must not see the first one's data and `/admin` must send it away.
7. Log in as yourself: `/admin` loads, Clients lists both accounts.

## 5. What I checked on 2026-12-29

**Passed**
- 16 automated tests, production build, 0 dependency vulnerabilities (a critical Vite dev-server advisory was fixed by updating Vite 8.3.5 → 8.4.6).
- No secrets in the repository. The only key in the code is Supabase's publishable key, which is meant to be public. Service-role and payment keys appear only as server-side secret names.
- All SQL files parse; `ALL_IN_ORDER.sql` contains every migration.
- Live site: every public page returns 200; security headers present (CSP, HSTS, no framing, no sniffing); pricing shows ₱299 / ₱699 / ₱1,499 from the database; no console errors.
- Anonymous visitors to the live database: private tables return nothing; admin functions answer "forbidden"; payment, email and billing functions answer "permission denied"; inserting a Super Admin role is denied; a missing wedding returns a clean "not found".
- Public pages at phone (360, 390) and tablet (768) and desktop (1440) widths: no sideways overflow, including the new 404 page and the "invitation isn't available" page.

**Fixed in this pass**
- Homepage overflowed 48 px on phones (QR caption); now wraps.
- Unknown addresses now show a real 404 page (`noindex`) instead of silently showing the homepage.
- A crashed page now shows a friendly "Something went wrong" screen with Reload and Home buttons instead of a blank page; a failed download right after a new release reloads once automatically.
- Terms and Privacy were placeholder stubs; now full documents.
- The invented contact email and the generic social links were removed; they come from settings you control.
- Placeholder testimonials are hidden (`VITE_SHOW_TESTIMONIALS=false`) until you have real reviews.
- Demo QR on the homepage points at this site instead of a domain you do not own.
- Added `robots.txt` (keeps `/app`, `/admin`, `/checkin` out of search), `sitemap.xml`, and share-preview tags.
- Removed two unused imports.

## 6. Known gaps (not blockers for a soft launch)
- Not verifiable from my side: real sign-up and login, uploads, payments, emails, the camera QR scanner. The click-through above covers these.
- No share-preview image yet (add `public/og-image.png` and an `og:image` tag).
- The app bundle is large (about 550 kB before compression); pages load fast on broadband, slower on weak mobile data.
- Xendit has no true auto-renew (invoices are emailed ahead); no proration on mid-period plan changes; refunds are manual.
- Seating is a table board, not a free-form floor plan.
- A few harmless lint warnings remain (impure `Date` calls during render).

## 7. CAPTCHA: Cloudflare Turnstile (free, no puzzles for most people)

The login, register, forgot-password and resend-verification forms now show a Turnstile check, and Supabase verifies it on the
server, so a bot that skips the widget is still refused. Google/Apple sign-in is not affected. Do the steps **in this order**:

1. **Create the widget.** Cloudflare dashboard → **Turnstile** → **Add widget**. Name it `Nuptera`; add the hostnames
   `inviteuonline.pages.dev` (and your custom domain later); mode **Managed**. Copy the **Site key** and the **Secret key**.
2. **Give the site key to the website.** Cloudflare → Workers & Pages → your project → Settings → Variables and secrets (build):
   add `VITE_TURNSTILE_SITE_KEY` = the Site key. Redeploy and wait until the new version is live.
   The site key is public by design. The **Secret key never goes into the code or into Cloudflare Pages.**
3. **Give the secret key to Supabase.** Supabase → Authentication → Attack Protection → **Enable CAPTCHA protection** →
   provider **Cloudflare Turnstile** → paste the **Secret key** → Save.
   Doing this before step 2 is live would make every login fail, because the site would not send a token yet.
4. **Test.** Open `/login` in a private window: the check appears and a wrong password shows the normal message, not a CAPTCHA error.
   Register a new account and use "Resend email" once.

If something goes wrong, switch CAPTCHA protection off in Supabase (step 3) and logins work again at once.
Not covered by Turnstile: the guests' RSVP, guestbook and photo posts. They call database functions that cannot verify a token,
so they are protected by the per-address rate limits in the database instead.

## 8. SEO, GEO and AEO (search engines, AI search, answer engines)

**What is built**
- Every public page has its own title, description, canonical address and share tags (the pasted-link preview uses `og-image.png`).
- The build writes real HTML for the homepage, pricing, templates, terms, privacy and each template demo (30 pages), so crawlers that do not run
  JavaScript (most AI crawlers and link-preview bots) still read the full text. Visitors see the normal app.
- Structured data (schema.org): Organization, WebSite, SoftwareApplication, FAQPage, BreadcrumbList, a template list, and your real plan prices from the
  database (added when the pricing page loads).
- Answer-engine content: 11 question-and-answer pairs written answer-first, and `/llms.txt`, a plain summary of the site for AI tools.
- `sitemap.xml` and `robots.txt` are generated on every build for the address in `VITE_SITE_URL`. AI search bots are explicitly allowed.
- Couples' invitations (`/w/...`), the app and the admin carry `noindex` and are never search results.

**What you do**
1. **Get a custom domain** (for example `your-domain.com`) and set `VITE_SITE_URL=https://your-domain` in Cloudflare, then redeploy. A `pages.dev` address ranks poorly
   and its reputation is shared with every other site on it. Add the domain to the Turnstile widget and to the Supabase redirect URLs too.
2. **Google Search Console** → add the site → choose the HTML tag method → put the `content` value into `VITE_GOOGLE_SITE_VERIFICATION`, redeploy, click Verify,
   then submit `/sitemap.xml`.
3. **Bing Webmaster Tools** → import from Search Console (or use `VITE_BING_SITE_VERIFICATION`). Bing feeds several AI search products.
4. If the domain is on Cloudflare: Security → Bots → make sure **Block AI bots** / AI Crawl Control is **not** blocking the search bots you want.
5. After deploy, check one page each in Google's **Rich Results Test**, the **Schema Markup Validator**, and a link preview (WhatsApp or Facebook Sharing Debugger).
6. Add real content over time: a few guides ("wedding checklist Philippines", "how to word a wedding RSVP"), real customer reviews, and links from vendors and
   wedding blogs. These matter more for ranking and for being cited by AI than any tag.

Nobody can promise a ranking or an AI citation. This makes the site fully readable and eligible; results depend on content, links and time.

## 9. Files for AI tools (added after section 8)

| Address | What it is |
|---|---|
| `/llms.txt` | Short plain-text summary: what Nuptera is, key facts, pages, plans, FAQ, templates. |
| `/llms-full.txt` | Everything in one file: About, features, how it works, **current plans and prices**, FAQ, all templates, the full Terms and the full Privacy Policy. |
| `/about` | A real About page (also in the sitemap and structured data). |
| `/terms`, `/privacy` | The Terms and Conditions and Privacy Policy pages (full documents, linked in the footer and the sign-up form). |

Plans and prices in `llms-full.txt` are read from your plans table **when the site is built**. After you change a price or plan in the admin, trigger a
new deploy (Cloudflare → Deployments → Retry, or push any commit) so the AI files update. The pricing page and its structured data are always live.
Set `VITE_CONTACT_EMAIL` and `VITE_COMPANY_NAME` before deploying so the AI files, About, Terms and Privacy carry your real contact details.

## 10. After the rename to Nuptera

The product is now called **Nuptera** everywhere in the code, emails, legal pages, SEO and AI files, share image and favicon. Things that live outside the code:

- Run `supabase/migrations/008_rename_nuptera.sql` in the Supabase SQL Editor (updates the stored site name; safe to re-run).
- Supabase → Authentication → Email Templates: edit the confirmation, reset and invite emails if they mention the old name, and set the sender name.
- Resend: set `EMAIL_FROM` to `Nuptera <hello@your-domain>` once the domain is verified.
- Cloudflare: rename the Turnstile widget. Old `VITE_COMPANY_NAME` / `VITE_CONTACT_EMAIL` values that mention `EverAfter` are now ignored (the build warns); set them to your real business name and a mailbox you read, then redeploy. Until you do, the footer shows no email and the legal pages say "through the contact details shown on this website".
- Add visit counting (optional): switch on Web Analytics in Cloudflare Pages, or set `VITE_CF_ANALYTICS_TOKEN`. Verify the site in Google Search Console and Bing Webmaster Tools and set `VITE_GOOGLE_SITE_VERIFICATION` / `VITE_BING_SITE_VERIFICATION`.
- After merging: run `supabase/migrations/022_schema_check.sql`, open Admin → System check, and fix anything it lists (see `docs/UPGRADING.md`).
- Xendit / Stripe / Google Search Console: use the new name for the business display name.
- The address is still `inviteuonline.pages.dev` until you add a custom domain (see section 3). Search the trademark register (IPOPHL) and domain availability for the name before you print or advertise it.
