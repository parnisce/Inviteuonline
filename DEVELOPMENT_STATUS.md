# Nuptera — Development Status

Stack decision: keep Vite + React (JS) + Tailwind v4 + Supabase, deployed on Cloudflare.

## Phase 1 — Homepage  ✅ built, awaiting review
Done
- Nuptera brand tokens (`src/index.css`), Cormorant Garamond + Inter, logo (`Brand.jsx`)
- Sticky nav; hero; features; how it works; 6 template previews; dashboard preview; QR section
  (real scannable QR via `qrcode`); pricing (monthly/annual toggle); testimonials; FAQ; CTA; footer
- Routes: `/`, `/pricing`, `/templates`, `/terms`, `/privacy` (+ existing login/register/reset)
- Pricing reads the `plans` table (`supabase/migrations/001_plans.sql`); dev-only fallback data
  is shown only in `npm run dev`, labelled as such. Production shows an error state, never hardcoded prices.

Remaining / needs you
- Run `supabase/migrations/001_plans.sql` in Supabase SQL Editor (not run by me).
- Add a real couple photo at `public/images/hero-couple.jpg` (hero falls back to a soft gradient).
- Testimonials are labelled placeholders — replace with verified, consented reviews.
- Terms/Privacy are draft stubs — need legal review. Social links and contact email are generic.
- Auth pages (`Login`, `Register`, `ResetPassword`) still use the old layout; restyled in Phase 2.
- `/forgot-password` currently aliases `/reset-password`.

## Phase 2 — Login & Registration  ✅ built, awaiting live auth test
Done
- Restyled Login / Register (first+last name, confirm password, terms, strength hint) / Forgot password /
  Reset password to the Nuptera split-screen design; loading, error and success states
- Email verification (`emailRedirectTo` → `/auth/callback`, resend), password recovery, secure logout
  (`signOut()` clears remember-me flags), "Remember me" (off = session ends with the browser)
- Google/Apple buttons appear only when `VITE_AUTH_GOOGLE=true` / `VITE_AUTH_APPLE=true` and the provider is configured in Supabase
- Roles: `supabase/migrations/002_roles_and_profiles.sql` — `user_roles` table, RLS read-own only, no client
  writes; signup trigger assigns `couple_owner` (metadata is never trusted). Super Admin is granted manually via SQL.
- Redirects by DB role: super_admin→/admin, couple→/app, coordinator→/coordinator, checkin_staff→/checkin;
  `/go` redirects a signed-in user to their home; `RequireRole` guards each area (UI convenience; RLS is the real gate)
- Verified in browser: validation messages, signed-out `/admin` → `/login?next=/admin`

Needs you
- Run migration 002 in Supabase, then promote yourself: see the comment at the bottom of the file.
- Live sign-up / verify / login / reset could not be tested from my sandbox (no network to Supabase). Please run through them once.
- In Supabase → Auth → URL Configuration add `http://localhost:5175/**` and your production URL as redirect URLs.
- Optional: `public/images/auth-couple.jpg` for the left panel photo.
- /admin, /app, /coordinator, /checkin show a placeholder until Phases 3–5.

## Phase 3 — Super Admin Dashboard  ✅ built, awaiting live test
Done
- `supabase/migrations/003_admin.sql` (parses cleanly; NOT yet run against a real database):
  `is_super_admin()`; tables weddings, subscriptions, subscription_events (history), payments, invitation_templates,
  promo_codes, announcements, support_tickets, platform_settings, admin_logs; plan limits columns;
  RLS on all (admin-only writes; owners read their own); `admin_overview()` and `admin_clients()` RPCs that
  re-check the role inside Postgres; audit trigger writing admin_logs for every admin write (client cannot skip it);
  trigger stopping users changing their own account status.
- `/admin` (lazy-loaded, guarded): all 15 sidebar sections — Overview (10 KPIs + 6 charts), Clients (search, sort, CSV, all
  9 actions) + client profile page, Weddings, Subscriptions (status tabs), Payments/Invoices, Plans & Pricing, Templates
  (create/preview/publish), Features & Limits, Promo Codes, Announcements, Support Tickets, Reports & Analytics (+CSV exports),
  Activity Logs (before/after diff), Storage, Platform Settings. Loading / error / empty / success states throughout.
- No fake data: every number is a database query; empty database shows zeros and "No data yet".

Needs you
- Run migrations 001 → 002 → 003 in order, then make yourself Super Admin (SQL in 002).
- Live admin testing wasn't possible from my sandbox (no Supabase access). Please click through each section; send me any error text.
- Test the security claims: sign in as a normal couple account and confirm `/admin` redirects away and that
  `select * from admin_logs` returns nothing for them.

Known gaps
- Suspension is recorded but not yet enforced at login / in couple-area RLS (do in Phase 4 with the tenant policies).
- Payments are read-only until Phase 5 webhooks; promo redemption and entitlement enforcement arrive in Phases 4–5.
- Storage figures stay at 0 until media uploads exist. `admin_clients()` lists only users holding the couple_owner role.

## Phase 4 — Couple / Customer Dashboard  ✅ built, awaiting live test
Done
- `supabase/migrations/004_couple_app.sql` (parses; NOT yet run, and its PL/pgSQL logic is untested against a real Postgres):
  - Tenancy: `wedding_members` + `is_wedding_member()/is_couple()`; every tenant table carries `wedding_id` with member-only RLS;
    suspended accounts lose access (`account_active()`); users cannot change protected wedding columns.
  - Entitlements in the DB: `plans.feature_keys`, `wedding_writable()`, `has_feature()`; gated write policies (seating, timeline,
    guestbook, media), publish/premium-template trigger, custom-URL gate, guest-limit trigger, collaborator limit in `add_wedding_member()`.
    Cancelled/expired = read-only; data is never deleted.
  - RPCs: `create_wedding` (workspace + trial + 18 starter tasks + budget categories), `my_entitlements`, team add/remove,
    `cancel_my_subscription`, public `public_wedding / submit_rsvp / get_my_rsvp / get_guest_pass / list_guestbook / post_guestbook /
    register_guest_photo`, staff `lookup_pass / check_in_guest` (atomic update: concurrent scans can't over-admit).
  - Storage: public `wedding-media` (gallery/guest photos, 5 MB images) and private `wedding-private` (receipts/contracts, signed URLs).
- `/app`: onboarding (8 steps) → overview (live data), checklist (list + calendar), budget (+chart, receipts), guests & RSVP
  (families, CSV import/export, personal RSVP links), invitation builder (templates, text, colors, fonts, gallery, desktop/mobile preview,
  publish), seating (dnd-kit drag/drop + dropdown fallback, print), vendors (+payments, contracts), timeline, memories, website settings
  (URL, QR download, RSVP rules, custom questions), team, subscription, account settings.
- Public, no account: `/w/:slug`, `/w/:slug/rsvp` (open or personal `?g=` link), `/w/:slug/guest-pass/:token`, `/w/:slug/memories`.
- `/checkin` (mobile QR scanner, html5-qrcode + manual code) and `/coordinator` (read view of invited weddings).
- Checked: build + lint pass; all modules load; CSV parser edge cases; invitation renderer escapes injected HTML and drops `javascript:` links.

Needs you
- Run migration 004 (after 001–003). Then test with 2 couple accounts: each must see only its own data; try a guessed `wedding_id`
  from the other account (should return nothing / be refused). Test a Basic-plan trial: publishing and seating must be refused.
- Nothing was exercised against live Supabase from my sandbox, and the camera scanner is untested. Report any error text.

Known gaps / next
- Plan changes are a support request until payments exist (Phase 5); cancel works. Reminder emails and receipts: Phase 5.
- Public RSVP/guestbook/photo endpoints have field limits but no rate limiting or CAPTCHA yet; open-RSVP spam could fill the guest limit.
- `wedding-media` is public-read (unguessable file names). `weddings.storage_bytes` isn't updated by uploads yet.
- Seating is a table board, not a free-form floor plan. Check-in shows per-pass counts, not event-wide totals.
- Suspended-account enforcement is in the database but the UI doesn't yet show a dedicated "suspended" message.
- Onboarding stores ceremony type + style together in `wedding_style`.

## Phase 5 — Integrations, hardening & deployment prep  ✅ written, NOT yet run against live services
Done
- `supabase/migrations/005_integrations.sql` (parses; unrun): email queue (retry/backoff/dead-letter), in-app notifications, DB rate limiter,
  idempotent `apply_payment` (invoice numbers, promo redemption once, period extension), payment failure → past_due + 7-day grace → read-only,
  lifecycle job (trial notices/expiry, grace expiry), RSVP reminders, renewal discovery, storage accounting + storage-limit enforcement in storage policies,
  `queue_invitations`, rate limits + emails + notifications inside the public RSVP/guestbook/photo functions, event-wide totals in check-in lookup.
  Money/lifecycle functions are executable by `service_role` only.
- Edge functions (`supabase/functions/`): `create-checkout` (server-computed price, promo check, Xendit invoice / Stripe Checkout), `xendit-webhook`
  (token check, amount verified against our pending row, idempotent), `stripe-webhook` (signature + replay window), `cancel-subscription`, `cron` (every 5 min).
  Shared, unit-tested: pricing, signature/constant-time compare, 11 email templates (all values HTML-escaped).
- App: real checkout (monthly/annual, promo, provider choice), invoices (print/PDF), cancel via provider, notification bell, "Email invitations" button,
  past-due banner, storage usage refresh, plan-fetch timeout.
- Security headers + strict CSP (`public/_headers`, `vercel.json`); verified the production build runs under that CSP with no violations.
- Tests: `npm test` (11 unit tests: pricing, Stripe signature incl. tamper/replay, email escaping, CSV) pass. `supabase/tests/security_tests.sql`
  (tenant isolation, privilege escalation, service-only functions, plan gating, payment idempotency, grace/cancel keeps data, QR double-admit, rate limit) —
  parses, but has NOT been run.
- Responsive: all public pages checked at 390px and 768px (no horizontal overflow); navbar breakpoint moved to 1024px after a cramped tablet layout.
- `DEPLOYMENT.md`: step-by-step setup, secrets, webhooks, scheduler, go-live checklist.

Not verified (needs your environment)
- Nothing in 005, the edge functions or the SQL tests has run against Supabase/Xendit/Stripe/Resend. The edge function TypeScript only passed a syntax check
  (no Deno available here), not a type-check or a deploy.
- Logged-in screens (/app, /admin, /checkin) were never rendered, so their mobile layout is untested; camera scanning is untested.
- Xendit field names/behaviour and Stripe event shapes follow the providers' documented APIs but were not exercised.

Known gaps
- Xendit has no true auto-renew: renewal invoices are emailed ~3 days before expiry (cron). Stripe renews automatically.
- Plan switches mid-period are charged in full and restart the period (no proration).
- Refunds are manual (provider dashboard) and not reflected automatically.
- No CAPTCHA on auth/public forms yet (database rate limits only); enable Supabase CAPTCHA.
- Email is plain transactional HTML; no unsubscribe/preferences; RSVP reminders capped at one per guest per 7 days.
- Admin → Payments is still read-only; invoice PDF is browser print, not a stored file.

## Invitation templates, round 2 (structure modelled on ChungDoi and Posh Invite)

Built (layouts and behaviour only; no third-party artwork, text or assets were copied):
- **19 templates.** Families have colour variants (Banner: green/burgundy/navy, Minimalism: brown/dark red/dark blue/green, Coastal: blue/teal, Boho: terracotta/sage, Sand: cream/noir) plus Floral, Modern Minimalist, Elegant Modern, Classic Gold, Luxury Dark, Botanical. Variants reuse the family artwork via `art` in `src/data/templates.js`.
- **New art:** Coastal Vows (waves and sun), Boho Sunset (stacked arches), Sand Minimal (hairline frame and olive sprig).
- **Envelope opening** (`EnvelopeCover.jsx`): sealed envelope with an initials wax seal, "Tap the seal to open", Skip, and an "Open the envelope again" link in the footer. Choose Envelope or Card per invitation in the builder (`content.cover_style`).
- **New invitation sections:** The Day (month calendar + Add to calendar `.ics`), per-venue attire and a short note, Q&A accordion (`content.faq`, max 8), live-stream button (`content.livestream_url`/`livestream_note`), RSVP block with the deadline.
- **Public gallery** (`/templates`): Style, Colour and Season filters, Most loved / New / Hot badges, and a demo page per template at `/templates/preview/:id` with a phone/desktop toggle and an opening-style switch (sample content only).
- **Builder:** attire and note fields per venue, a Q&A and live-stream card, an opening-style select, and style chips in the template picker.
- No database migration. All new settings live in `wedding_websites.content` (jsonb).

Not done / notes:
- Not tested against a real Supabase: saving the new builder fields and the public page with real data.
- Admin → Templates rows override the built-in list in the builder picker; add rows with these slugs to list them there (green, green-burgundy, green-navy, brown, brown-red, brown-blue, brown-green, coastal, coastal-teal, boho, boho-sage, sand, sand-noir, plus the originals).
- "Where to stay" (hotel suggestions), a vertical envelope and a guest-wishes feed are not built.
- Calendar download is client-side only; it is generated from the first venue's time.

- **Photo gallery is a 3D coverflow slider** (modelled on the layout idea of ChungDoi's gallery, own code): the active photo sits flat in the middle, neighbours turn away and shrink on both sides, and it wraps around. Swipe, arrows or arrow keys; gentle autoplay that stops once a guest touches it and is off in the builder preview and for reduced-motion users. Tapping the active photo opens the full-screen viewer.

- **Schedule card + bold headings** (layout idea from ChungDoi's Dark Red demo, own artwork): a bold "Dress Code" block with outlined swatches, then a deep accent-coloured card holding the wedding day schedule (large times, dotted centre line, small icons chosen from keywords such as photo, cake, dinner, toast, ceremony, dance) with a peony spray straddling the card edge. On by default for Minimalism - Dark Red; any invitation can choose it under Timeline > Schedule style (`content.schedule_style`: `card` or `plain`).

- **Simple timeline restyled** to match the schedule card's structure: large serif times in the accent colour, a centre line with dots, small accent-coloured icons beside matching events (the icon column only appears when at least one event matches), and rows that rise in one by one.

- **RSVP and guestbook as popups**: the RSVP button and "Sign our guestbook" now open a popup on the invitation (bottom sheet on phones; Esc, backdrop or X closes; focus is trapped and restored). Forms live in `components/invitation/RsvpForm.jsx` and `GuestbookPanel.jsx`, shared with the standalone `/w/:slug/rsvp` (still used by personal `?g=` links and emails) and `/w/:slug/memories` pages. In the builder preview and template demos the popups work in preview mode and never write to the database. The guestbook popup also lists earlier messages and the photo upload.
- **Sticky RSVP button**: the bottom "Be our guest" RSVP block is removed; a round RSVP button now floats at the bottom centre once the guest scrolls past the first screen (hidden at the top, while the popup is open and in the builder preview). The reply-by date is shown inside the RSVP popup.
- **Hero shows the main venue and date**: the first venue's name, address, start time, note, attire and the SATURDAY | 19 | JUNE date block now sit in the hero under the names. That venue's map card keeps only its title, the map and Get directions; any further venues (e.g. Reception) keep their full details in their own card.
- **Venue cards simplified**: each card now shows its title, a small venue name, the map and Get directions. Time and date no longer appear in the cards (they are in the hero and the wedding day calendar). Venues other than the first still show their address, note and attire. The map sits right under the text rather than at the card bottom.
- **Invitation builder**: "Save draft" is now "Update invitation" (header button) and a sticky "Update invitation" bar floats at the bottom of the builder while scrolling. Both save the template, theme and content; on a published invitation that updates the live page. Toasts now say "Invitation updated".
- **Asset caching hardened**: `/assets/*` no longer uses a one-year immutable cache. Because `_redirects` answers any unknown path with index.html (200), a browser could cache that HTML under a stylesheet/script URL for a year and render the site unstyled. Assets are now cached 5 minutes and revalidated. A browser that already stored a bad copy needs one hard refresh (Cmd+Shift+R) or cleared site data.
- **Stylesheet URL refreshed**: a tiny base CSS rule (`text-size-adjust`) changes the built stylesheet's content hash (index-CyIj3ml3.css -> index-DGDyeiTU.css). Browsers that had cached an HTML page under the old stylesheet URL (it was served with a one-year immutable cache) load the new URL on their next visit, with no manual cache clearing.

- **Templates de-duplicated, six new designs, popup picker**: the gallery, homepage and builder now list one entry per design (`TEMPLATE_LIST`); the colour variants (`brown-red`, `green-navy`, ...) stay in `TEMPLATES` so saved invitations and demo URLs still render, and show up as colour dots/swatches instead of separate cards. New designs: Midnight Stars, Tropical Palms, Lavender Fields, Editorial Mono, Watercolor Blush, Autumn Harvest (17 designs total). The builder's Template card is now a summary (preview, name, colour swatches) with a "Change template" button that opens a wide popup (`Modal size="xl"`) with the style chips and the grid. Picking a swatch switches colour variant and clears custom theme colours. Not verified: the builder itself (needs a login); checked via build/lint and the public demo routes.

- **Seven wedding-themed templates (24 designs total)**: Wildflower Meadow (bottom row of wildflowers + trailing vines), Line Bloom (single-line flower sketch), Frosted Arch (glass arch over a green floral wash), Baroque Gold (ornate gold frame with blossom corners), Crimson Gold (deep red, gold lattice, arch frame), Love Letters (giant "LOVE" lettering with a script line) and Pearl Ivory (a pearl-string arch). New `arch: true` template flag shows the couple's hero photo in an arched, gold-bordered window under the names (`ArchPhoto`), used by Crimson Gold, Pearl Ivory and Baroque Gold; the builder's photo hint adapts. The template demo supplies a stand-in photo for `arch` designs. All artwork is original SVG/CSS; none is copied from the reference sites. Not verified: arch photo with a real upload and the builder (needs a login).

- **Hero photo behind the template design; heart fix; mobile audit**: when a couple uploads a hero photo, the photo is now the bottom layer, the template's artwork (frames, florals, stars, glass arch, sparkles, ...) is drawn in front of it and all text sits above both (`Backdrop` got a `photo` prop that drops its solid fills and opaque scenes such as the marble, paper grain, mountain scene and night-sky gradient). The divider heart under the names was redrawn in proper proportions (it was a wide, flat shape). The Love Letters card preview no longer lets "LOVE" run over the names. Phone-width checks (390px and 768px) of every public, auth, couple-app and admin route found no horizontal overflow; small fixes: the app header's "Log out" no longer wraps, the PageHeader action row centres its badge, and the photo-darkness slider is hidden for arch-photo designs where it has no effect. Verified with a throwaway stand-in for the Supabase client (outside the repo), so layouts were checked with sample data, not real database rows.

- **Image uploads made robust**: photos (hero, logo, gallery, guest photos, receipts that are images) are now decoded in the browser, turned the right way up, shrunk to at most 2400 px (800 px for logos) and re-saved as a clean JPEG (PNG for logos, to keep transparency) before upload (`src/lib/image.js`). This fixes failures from wrong or missing file types, very large phone photos and formats the storage bucket does not list. Pickers accept any image; the raw-file limit is 25 MB. Upload errors now name the real cause instead of a generic message. Music uploads are unchanged.

- **Custom Design (design-it-yourself invitation)**: a new first template, "Custom Design". Couples open a full-screen studio from the builder (Template card -> "Open the designer") and lay out their own card: text (10 fonts, size, colour, bold/italic/caps, spacing, shadow, alignment), photos (uploaded through the same image preparation as other photos), shapes (rectangle, circle, frame, line, heart, arch, diamond), a background colour or photo with a darkening slider, card shape (3:4, 4:5, 5:7, 9:16, 1:1) and a per-item entrance animation. Items are moved by dragging (with centre snap guides), resized with the corner square, rotated with the dot above, and can be duplicated, locked, reordered, nudged with the arrow keys, and undone/redone (Cmd/Ctrl+Z). Four starting layouts (classic frame, clean and modern, photo cover, blank) are pre-filled with the couple's names, date and venue. The design is stored as JSON in `wedding_websites.content.custom_design` (no migration); positions are percentages and text sizes are percentages of the card width, so it scales from phone to 1440px desktop. The card sits at the top of the invitation with the RSVP button under it, and every other section (countdown, venues, gallery, timeline, RSVP, guestbook) works as in the other templates. `normalizeDesign()` clamps and whitelists everything read back (fonts, colours, numbers, layer count) because the JSON is editable and shown to guests; image sources are only storage paths or data URLs, never arbitrary web addresses. Extra Google Fonts added (Playfair Display, Lora, Cinzel, Montserrat, Allura, Dancing Script, Parisienne). Known limits: one resize handle per item (the sliders cover the rest), no multi-select, no snapping other than centre lines, uploaded photos removed from a design stay in storage until the wedding is cleaned up.

## Launch-readiness pass (2026-12-29)

See `LAUNCH_CHECKLIST.md` for the full audit and the steps you must do in Supabase and Cloudflare.
Code changes: Vite security update, real Terms/Privacy, 404 page, error boundary with one-time reload after a release,
configuration-driven footer (`VITE_CONTACT_EMAIL`, `VITE_SOCIAL_*`), testimonials hidden by default
(`VITE_SHOW_TESTIMONIALS`), `robots.txt`, `sitemap.xml`, share tags, phone overflow fix on the QR caption.
Before launch: confirm Supabase email verification is enabled and test accounts are deleted (see checklist).

## CAPTCHA + SEO/GEO/AEO (2026-12-29)

- **Turnstile:** `components/auth/Turnstile.jsx`, used by Login, Register (sign-up and resend) and Forgot password. Token goes to Supabase as `captchaToken`.
  Off until `VITE_TURNSTILE_SITE_KEY` is set. CSP allows `challenges.cloudflare.com`. Setup order is in `LAUNCH_CHECKLIST.md` section 7.
- **SEO:** `data/seo.js` (titles, descriptions, FAQs, JSON-LD) and `data/legal.js` are shared by the app (`lib/useSeo.js`) and `scripts/prerender.mjs`,
  which runs after `vite build` and writes 30 static pages, `sitemap.xml`, `robots.txt`, `llms.txt`. Private areas are `noindex` (meta tag and `X-Robots-Tag`).
  Plan prices in structured data come from the plans table at runtime. Tests: `tests/seo.test.mjs`.

## AI visibility (2026-12-29)

`/about` page (data in `data/about.js`), `llms.txt` (short) and `llms-full.txt` (everything: about, features, live plan prices read from the database at build time,
FAQ, templates, full Terms and Privacy). Every page links `llms.txt` with `<link rel="alternate">`. Prices in the AI files refresh on the next deploy.

## Renamed to Nuptera (2026-12-29)

All user-facing text, emails, legal pages, SEO/AI files, share image and favicon now say Nuptera. Migration 008 updates the stored site name. The package name,
the Cloudflare project name and the pages.dev address are unchanged.
