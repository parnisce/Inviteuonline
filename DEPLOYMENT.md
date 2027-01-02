# Nuptera — deployment & go-live guide

Everything below can be done on a **staging** Supabase project first. Do that. Do not point test keys and live keys at the same project.

## 0. What runs where
| Piece | Where | Secrets? |
|---|---|---|
| React app (`dist/`) | Cloudflare Workers assets (`npm run deploy`) or Vercel | none — only the public Supabase URL + publishable key |
| Database, auth, storage, RLS | Supabase | — |
| `create-checkout`, `cancel-subscription`, `xendit-webhook`, `stripe-webhook`, `cron` | Supabase Edge Functions | **service-role key + payment/email keys live only here** |

## 1. Database (Supabase SQL Editor, in order)
1. Run **`supabase/profiles.sql` first** (creates the `profiles` table that 002 builds on), then `migrations/001_plans.sql` → `002_roles_and_profiles.sql` → `003_admin.sql` → `004_couple_app.sql` → `005_integrations.sql` → `006_fix_create_wedding.sql` → `007_background_music.sql` (audio bucket for invitation music). All are safe to re-run. If you ran 004 before the `slug is ambiguous` fix, also run `migrations/006_fix_create_wedding.sql` once. Shortcut: `supabase/ALL_IN_ORDER.sql` is the same six files concatenated in that order.
2. Make yourself Super Admin (SQL at the bottom of 002; replace the email).
3. **Run the tests** on staging: paste `supabase/tests/security_tests.sql` and run. It rolls back and ends with `ALL SECURITY TESTS PASSED`. If any line says `TEST FAILED`, stop and send it to me. (These tests were written without access to a live database, so a failure may be a test bug — but treat it as a real bug until proven otherwise.)
4. Edit real prices/limits in **Admin → Plans & Pricing** and features in **Admin → Features & Limits**. The `001` seed prices are development defaults.
5. Auth → URL Configuration: Site URL = your production URL; add `https://your-domain/**` and `http://localhost:5175/**` as redirect URLs. Enable "Confirm email". Optionally enable Google/Apple providers, then set `VITE_AUTH_GOOGLE=true` / `VITE_AUTH_APPLE=true`.
6. Auth → rate limits & CAPTCHA: enable Supabase's CAPTCHA (hCaptcha/Turnstile) for sign-up and password reset. The public RSVP / guestbook / photo endpoints are already rate-limited in the database (30 RSVPs/hour per IP per wedding, 60/hour new open-RSVP guests per wedding).

## 2. Edge functions
```bash
npm i -g supabase            # or: brew install supabase/tap/supabase
supabase login && supabase link --project-ref <your-ref>
cp supabase/functions/.env.example supabase/functions/.env.local   # fill in
supabase secrets set --env-file supabase/functions/.env.local
supabase functions deploy create-checkout cancel-subscription xendit-webhook stripe-webhook cron
```
`supabase/config.toml` turns off Supabase's own JWT check for these because each function authenticates itself: user JWT (`create-checkout`, `cancel-subscription`), provider signature/token (webhooks), `CRON_SECRET` (cron).

### Xendit
- Dashboard → Settings → Webhooks → **Invoices paid** (and expired) URL: `https://<ref>.supabase.co/functions/v1/xendit-webhook`; copy the *verification token* into `XENDIT_WEBHOOK_TOKEN`.
- Xendit invoices are one-off, so renewals are handled by the cron job: it creates a new invoice ~3 days before each period ends and Xendit emails the payer.

### Stripe
- Developers → Webhooks → endpoint `https://<ref>.supabase.co/functions/v1/stripe-webhook`, events: `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`. Copy the signing secret to `STRIPE_WEBHOOK_SECRET`.
- Stripe bills recurring automatically; failed payments move the account to **past due** with a 7-day grace period.

### Resend
- Verify your sending domain, create an API key, set `RESEND_API_KEY` + `EMAIL_FROM`. Until then emails simply stay queued in `email_queue`.

### Scheduler (every 5 minutes)
Runs lifecycle (trial/renewal/grace), RSVP reminders, Xendit renewal invoices, storage totals and email delivery. In the SQL editor (enable the `pg_cron` and `pg_net` extensions first):
```sql
select cron.schedule('nuptera-cron', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://<ref>.supabase.co/functions/v1/cron',
    headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>', 'Content-Type', 'application/json'),
    body := '{}'::jsonb) $$);
```
(Anyone who can read `cron.job` can read that secret — keep that role restricted, or use an external scheduler instead.)

## 3. The web app
```bash
cp .env.example .env.local     # set VITE_PAYMENT_PROVIDERS=xendit,stripe once the functions + keys are live
npm ci && npm test && npm run lint && npm run build
npm run deploy                 # Cloudflare (wrangler)  — or push to Vercel
```
`public/_headers` (Cloudflare) and `vercel.json` (Vercel) set HSTS, a strict Content-Security-Policy (script-src 'self'), clickjacking protection and camera permission for the check-in page only. If you add a new third-party script/font/image host, add it to the CSP. If your Supabase project uses a custom domain, add it to `connect-src` and `img-src`.

## 4. Go-live checklist
- [ ] Migrations 001–005 applied; `security_tests.sql` passes on staging.
- [ ] Your account is Super Admin; a second test account is a normal couple (try `/admin` → must bounce).
- [ ] Test-mode payment end to end: checkout → webhook → plan active → receipt email → invoice opens. Then replay the same webhook (must not double-credit), and test a failed payment.
- [ ] Switch provider keys from test to live **only after** the above; update the webhook URLs/secrets for live mode.
- [ ] Real legal text in `/terms` and `/privacy` (currently drafts); real contact email and social links in the footer; real hero/auth photos in `public/images/`.
- [ ] Replace the placeholder testimonials or remove the section.
- [ ] Supabase: enable daily backups / PITR; set a spend cap; turn on CAPTCHA (see 1.6).
- [ ] Never ship the service-role key to the browser. `grep -r service_role dist/` must print nothing.
- [ ] Run a quick mobile pass on a real phone, including the camera scanner at `/checkin` (needs HTTPS).

## 5. Operations notes
- **Cancelling never deletes wedding data.** Expired/cancelled workspaces are read-only; guests can still open the public invitation unless the couple unpublishes it.
- **Refunds** are done in the provider dashboard; mark the payment `refunded` in Admin → Payments.
- **Dead emails** (5 failed attempts) show as `status = 'dead'` in `email_queue` with the last error.
- Public guest photo uploads are capped at 5 MB/image by the bucket and count against the plan's storage limit.

## 6. AI Copilot (optional; off until you switch it on)
1. Run the AI migrations. If you are at migration 008, paste **`supabase/UPGRADE_FROM_008.sql`** into the SQL Editor and run it once; it is migration 009 onward, in order (each safe to re-run). Until this is done `/app/ai` shows "Could not find the function public.ai_status".
2. Deploy the two functions: `supabase functions deploy ai-chat ai-approve`.
3. Set the secret **`OPENROUTER_API_KEY`** (Supabase → Edge Functions → Secrets, or `supabase secrets set OPENROUTER_API_KEY=...`; never put it in the code, `.env` files that get committed, or chat). Give that OpenRouter key a credit limit. If it is not set, `ANTHROPIC_API_KEY` is used instead (Anthropic direct). Default model: `anthropic/claude-sonnet-5.6`; change it per assistant in Admin → AI Management → Agents, or for all with `AI_MODEL` or the `ai_default_model` platform setting (any OpenRouter name such as `deepseek/deepseek-v4.1-flash-1214` for a cheaper model; it must support tool calling). Requests ask OpenRouter to use only providers that do not store prompts or train on them (`data_collection: deny`); set `OPENROUTER_ALLOW_DATA_COLLECTION=true` only if you accept the smaller choice of providers that leaves out. The real cost of each call is recorded from OpenRouter's response. Optional: `AI_MODEL`, `AI_PRICE_IN_PER_MTOK` and `AI_PRICE_OUT_PER_MTOK` (your provider's per-million-token prices, so an estimated cost is recorded; without them cost shows 0 but tokens are still logged).
4. **Set a monthly spending limit in the AI provider's console first.**
5. Admin → Platform Settings: set `ai_enabled` to `true`. Admin → Plans: check "AI messages per month" for each plan.
6. Update the Privacy Policy: conversations are sent to the AI provider.

To turn it off at any time, set `ai_enabled` back to `false`.

**All Users, Inquiries and the admin sign-in (migration 016).** (1) Run `supabase/migrations/016_admin_users_inquiries.sql`; (2) `supabase functions deploy contact-inquiry --no-verify-jwt`; (3) deploy the site. The Contact page uses the same `TURNSTILE_SECRET_KEY` Edge Function secret and `VITE_TURNSTILE_SITE_KEY` as the guest photo uploads. Administrators sign in at `/admin/login`; the page reads the role from the database after sign-in and signs anyone else straight back out. New messages from `/contact` appear under **Inquiries** in the admin sidebar. No email is sent when one arrives (you check the page), and nothing replies automatically.

**System check, analytics and upgrades (migration 022).** Run `supabase/migrations/022_schema_check.sql` (safe to re-run), then deploy the site. **Admin → System → System check** lists which database updates and server functions are in place and which settings are missing. For visit counting, either switch on **Web Analytics** in Cloudflare Pages, or set `VITE_CF_ANALYTICS_TOKEN` to the 32-character token (not both); it never runs on `/app` or `/admin` and the privacy policy mentions it automatically. The regular upgrade routine, release order and rollback steps are in `docs/UPGRADING.md`. After adding a migration run `npm run build:sql` (it writes `supabase/ALL_IN_ORDER.sql` and `supabase/UPGRADE_FROM_008.sql`).

**Unstyled page right after a deploy (self-repair).** While a new version goes live, Cloudflare can briefly answer a stylesheet or script address with an HTML "not found" page, and a browser may keep that for a few minutes (the console says "Refused to apply style ... MIME type ('text/html')"). Every page now loads `/heal.js` first: when a built file under `/assets/` fails to load, it fetches the file again from the network (replacing the bad cached copy), waits 2, 5 and 10 seconds between tries, and reloads the page once the real file arrives (at most twice per visit). Nothing to configure. If a visitor is still stuck, a hard refresh (Cmd+Shift+R) fixes it.

**Memory suggestions and Recent activity (no SQL).** Redeploy `ai-chat` (`npx supabase functions deploy ai-chat`) and the site. The assistants are now told to propose memory notes themselves when the couple states or agrees to something lasting; those proposals appear under "Waiting for your approval". The Wedding memory card also offers one-click notes built from the couple's own wedding profile, and an "Ask <assistant> to suggest notes" button. Recent activity now lists real events: chats, suggestions and decisions, saved notes and briefings. Timeouts and rate limits get their own message for couples; the exact failure reason is still in Admin → AI Management → Security.

**Wedding detail page in the admin (migration 021).** Run `supabase/migrations/021_admin_wedding_detail.sql` in the SQL Editor (safe to re-run), then deploy the site. In Admin → Weddings, a row (or the couple name) now opens a page with the invitation and RSVP links, the owner and plan, the team, and totals for guests, checklist, budget and vendors. It shows totals only: no guest names, contact details, RSVP messages or vendor names. Super admin only, checked in the database. The upgrade file `UPGRADE_009_TO_021.sql` now includes it.

**Admin dashboard counts (migration 017).** Run `supabase/migrations/017_admin_attention.sql` in the SQL Editor (safe to re-run). It adds `admin_attention()`, which feeds the sidebar badges and the "Needs your attention" list. Until it is run the admin still works, but the badges and that list stay empty.

**Fuller wedding checklist (migration 018).** Run `supabase/migrations/018_checklist.sql` in the SQL Editor (safe to re-run). New weddings now start with about 80 recommended tasks, dated from the wedding day, and the Checklist page has an **Add recommended tasks** button that adds the ones an existing wedding is missing. It does not change or duplicate tasks a couple already has, and the original 18 are recognised by title. Some legal tasks describe the Philippines; review them for any other market (`checklist_template()` is where the list lives).

**CAPTCHA on guest photo uploads (migration 015).** Guests now get an upload slot only through the new `guest-photo-slot` Edge Function, which checks the Cloudflare Turnstile token. Steps, done together because the old and new pieces depend on each other: (1) `supabase functions deploy guest-photo-slot --no-verify-jwt`; (2) run `supabase/migrations/015_guest_upload_captcha.sql`; (3) deploy the site. Photo uploads may fail for a minute or two between the steps. Then set the Edge Function secret `TURNSTILE_SECRET_KEY` (the same Secret key you gave the Supabase CAPTCHA settings; keep it out of the repository and the browser). The widget uses the existing `VITE_TURNSTILE_SITE_KEY`. **If the secret is set but the site key is not, guests cannot upload** (the function answers `captcha_required`); if the secret is not set, the check is skipped and only the rate limits apply.

**Guest photo uploads (migration 014).** Run `supabase/migrations/014_guest_upload_slots.sql` (safe to re-run) and deploy the site. Guests now ask for a one-time upload slot first; the old open upload rule is removed. Run the migration and deploy the site together: an old cached page would still try the old direct upload and be refused until it reloads.

**Admin chart fix (migration 013).** Run `supabase/migrations/013_ai_admin_series.sql` (it replaces one admin report function, safe to re-run). Nothing to redeploy.

**Semantic memory (migration 012).** Run `supabase/migrations/012_ai_semantic_memory.sql` (it enables the `vector` extension; Supabase allows this on all plans) and redeploy `ai-chat` and `cron`. No new secrets. The first time a couple chats, or when `cron` next runs, their saved notes are indexed. Check Edge Function logs for `embeddings_unavailable` once: if it appears, the built-in model is not available in your region and chat quietly falls back to showing the newest notes.

**Admin AI Management (migration 011).** Run `supabase/migrations/011_ai_admin.sql` and redeploy `ai-chat` (it now checks the per-agent monthly cap). Then open Admin → AI Management. The AI switch is there too (it asks you to confirm). To see estimated costs, set the function secrets `AI_PRICE_IN_PER_MTOK` and `AI_PRICE_OUT_PER_MTOK` to your provider's prices per million tokens; without them cost shows $0 but tokens are still counted.

**Daily briefings and weekly reports (migration 010).** No extra secrets and no new schedule: they run as the `ai_automations` step of the existing `cron` function (the same `CRON_SECRET` and the same 5-minute schedule). Run `supabase/migrations/010_ai_automations.sql`, redeploy `cron`, and they start once `ai_enabled` is true. They use no AI provider quota and send nothing outside Nuptera. To check them: Supabase → Table editor → `ai_jobs` (look for `status = 'failed'` and the `last_error` column).

## Demo data (testing only)

`supabase/demo/demo_wedding.sql` fills a **test** couple account with a complete invented wedding: a published invitation (story, schedule, 28-line entourage, dress-code palette, FAQ, gallery), 50 guests with RSVPs and QR passes, 8 seating tables, 14 vendors with quotations and payments, a 24-line budget, the checklist (partly done), a wedding-day timeline, guestbook messages and AI memory notes. The account is set to the Premium plan so every page is switched on.

1. Register the account at `/register` (the script does not create accounts).
2. Put that account's email on the line marked `EDIT` at the top of the file, paste the whole file into Supabase, SQL Editor, and run it.
3. If the account already has a wedding, the script stops without changing anything. Setting `v_replace` to `true` deletes that wedding's tasks, budget, vendors, guests, seating, gallery and notes first, so only do that for an account you are happy to reset.

Guests have no real email addresses (pending guests have none, the rest use the reserved `demo.invalid` domain), so reminders can never reach a real person. The pictures are small illustrations stored inside the records, which the app shows through `src/lib/inlineImage.js` (only `data:image/...` addresses, never web addresses). **Delete the demo wedding before you invite real users** (the last lines of the script show how). The database tests run the script on a throwaway Postgres (`npm run test:db`).

