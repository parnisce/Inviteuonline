# EverAfter — soft-launch checklist

Live site: https://inviteuonline.pages.dev · Supabase project: `synieoxljnlnzctwvash`
Audit date: 2026-12-29. "Checked" means I ran it; "You" means it needs your Supabase, Cloudflare or provider accounts.

## 1. Must do before inviting anyone

| # | Item | Why |
|---|------|-----|
| 1 | **Make sure email verification is ON.** Supabase → Authentication → Providers → Email → enable **Confirm email**, then check it by registering with a new address. | Without it anyone can register with an address they do not own. |
| 2 | **Delete any test accounts** you created for testing, especially the test Super Admin:<br>`delete from auth.users where email in ('admin.test@example.com','couple.test@example.com');` | A test admin with a weak password must not exist on a live site. |
| 3 | **Make your real account the Super Admin** (SQL at the bottom of `002_roles_and_profiles.sql`), then log in and confirm `/admin` opens. | Admin is granted only in the database. |
| 4 | **Run migrations 006 and 007** if not done (006 fixes workspace creation, 007 creates the song bucket). Re-running any file is safe. | Onboarding and song upload fail without them. |
| 5 | **Auth redirect URLs.** Authentication → URL Configuration: Site URL `https://inviteuonline.pages.dev`; redirect URLs `https://inviteuonline.pages.dev/**` and `https://*.inviteuonline.pages.dev/**`. | Verification and reset emails link back here. |
| 6 | **Set your business details** as Cloudflare Pages build variables (Settings → Environment variables), then redeploy: `VITE_COMPANY_NAME`, `VITE_CONTACT_EMAIL`, `VITE_SOCIAL_INSTAGRAM` / `_FACEBOOK` / `_PINTEREST` (full `https://` links). | Empty values are hidden, so the footer shows no Contact link until you set an email. Terms and Privacy use the same email. |
| 7 | **Have a lawyer read `/terms` and `/privacy`.** They are written for this product and the Philippine Data Privacy Act, but they are not legal advice. | You are the one who is bound by them. |
| 8 | **Turn on CAPTCHA** (Supabase → Authentication → Attack Protection). | The code has none; the database only rate-limits RSVP, guestbook and photo posts. |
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
- Invented contact email `hello@everafter.app` and the generic social links removed; they come from settings you control.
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
