# Upgrading and keeping Nuptera healthy

Everything here is meant to be done by one person in a few minutes. Nothing needs a developer unless you add a feature.

## 1. First stop: Admin → System check
Open **Admin → System → System check**. It reads (and changes nothing) and shows:
- **Database updates:** every migration, marked Applied / Not run / Partly applied. Anything not run has its file name next to it.
- **Server functions:** which Edge Functions answer (`ai-chat`, `ai-approve`, `guest-photo-slot`, `contact-inquiry`, and the two payment functions). "Not reachable" means not deployed.
- **Site settings:** contact email, CAPTCHA key, analytics, payments, search-engine tag, as built into the version you are viewing.

It needs migration `022_schema_check.sql` itself. If the page says it needs a database update, paste `supabase/UPGRADE_FROM_008.sql` (or `ALL_IN_ORDER.sql` on a brand-new project) into Supabase → SQL Editor and run it; every migration is safe to run again.

The same idea works everywhere else: when a page needs a migration that has not been run, the data error now names the file (for example "needs a database update … 021_admin_wedding_detail.sql") instead of "could not find the function".

## 2. Order of a release
1. **Database first:** run any new migration files in Supabase (SQL Editor). They only add things, so the old site keeps working.
2. **Functions next:** `npx supabase functions deploy <name>` for any function that changed (`DEPLOYMENT.md` has the list and the secrets).
3. **Site last:** merge the pull request; Cloudflare Pages builds and deploys it.
4. Open **System check** and click **Check again**.

## 3. Adding a feature that needs a database change
1. Add `supabase/migrations/NNN_short_name.sql` (next number, no gaps). Use `create table if not exists`, `create or replace function`, `drop policy if exists` before `create policy`, so it can be run twice. A test fails if you do not.
2. Add an entry for it in `src/lib/dbSetup.js` listing what it creates (`table:x`, `fn:y`, `ext:z`); leave `probes` empty if it only changes data. A test checks the list against the SQL, and the database test confirms every listed object exists.
3. `npm run build:sql` rewrites `supabase/ALL_IN_ORDER.sql` and `supabase/UPGRADE_FROM_008.sql` from the migrations. `npm test` fails if you forget.
4. `npm test` (about 220 checks) and, if you touched SQL, `npm run test:db` (applies everything to a throwaway Postgres; needs `pip install pgserver` once).

## 4. Keeping packages current
- **Dependabot** opens one grouped pull request a week for minor and patch updates, and one a month for the build workflow. It never jumps a major version by itself.
- Merge it when the **Checks** job is green. The job runs lint, all tests, the production build, a dependency audit and the database tests on every pull request, so a broken update cannot merge quietly.
- Major versions (for example `@tanstack/react-table` 9, `@cloudflare/vite-plugin` 2): upgrade on purpose, in their own pull request, and open the site afterwards.
- `npm run build` runs a quick lint of `src` first. A mistake that would crash a page (such as using a value before it is declared) fails the build, so Cloudflare keeps the previous working site live instead of deploying the broken one.

## 5. If something goes wrong
- **A page is broken after a deploy:** Cloudflare Pages → Deployments → choose the last good one → **Rollback**. Database updates only add things, so rolling the site back is safe.
- **A page shows "needs a database update":** System check tells you which file to run.
- **A page is unstyled right after a deploy:** it repairs itself within seconds (`public/heal.js`); a hard refresh (Cmd+Shift+R) fixes a stuck browser.
- **Data was changed or deleted by mistake:** Supabase → Database → Backups. Point-in-time recovery needs a paid Supabase plan; check what your plan keeps.
- **The AI says it is not connected:** Edge Function secret `OPENROUTER_API_KEY` missing or out of credit, or `ai_enabled` is off in Admin → Platform settings.

## 6. A routine that keeps it healthy
| When | What |
|---|---|
| Every visit to admin | Look at the red counts in the sidebar (new inquiries, open tickets, past-due subscriptions). |
| Weekly | Merge the Dependabot pull request if Checks is green. Skim Admin → AI management → Security for failed requests. |
| Monthly | Open System check. Look at Supabase usage and storage, your OpenRouter spending, and the Cloudflare Web Analytics numbers. |
| Each time you add a domain | Set `VITE_SITE_URL`, redeploy, re-verify Search Console, resubmit `/sitemap.xml`. |
| Before any big change | Read the pull request's "for the reviewer" section: it says which SQL to run and which functions to deploy. |

## 7. Settings that are baked into the build
These are Cloudflare Pages build variables; changing one needs a new deploy (Deployments → Retry, or merge anything). Values left over from before the rename to Nuptera (anything containing "EverAfter") and invalid email addresses are ignored on purpose, and the build prints a warning naming them.

`VITE_SITE_URL`, `VITE_COMPANY_NAME`, `VITE_CONTACT_EMAIL`, `VITE_SOCIAL_*`, `VITE_TURNSTILE_SITE_KEY`, `VITE_CF_ANALYTICS_TOKEN`, `VITE_GOOGLE_SITE_VERIFICATION`, `VITE_BING_SITE_VERIFICATION`, `VITE_PAYMENT_PROVIDERS`, `VITE_SHOW_TESTIMONIALS`. See `.env.example`. Secrets (AI, payment, CAPTCHA secret, email) are never build variables; they are Supabase Edge Function secrets.

## 8. What is still manual
- There is no error-monitoring service; problems surface in the Activity log, AI Security tab, Supabase logs and what testers report. Adding one (for example Sentry) is the next step when traffic grows.
- Daily briefings and reminders need the `cron` function's `CRON_SECRET` and a 5-minute schedule (`DEPLOYMENT.md` section 4). System check cannot see this from a browser.
- Refunds and real payment reconciliation are done in the provider's dashboard.
