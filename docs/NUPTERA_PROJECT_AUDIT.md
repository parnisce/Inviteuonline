# Nuptera · Project audit (Phase A)

Audit date: 2026-12-29 · Branch audited: `main` (includes the EverAfter → Nuptera rename) · Method: read the repository and the SQL migrations; nothing here was assumed.
Not verified from the sandbox: anything that needs the live Supabase project, Cloudflare, Xendit/Stripe/Resend or a real AI provider.

## 1. The most important finding: the stack is not the one the master prompt assumes

| Master prompt says | Repository actually has |
|---|---|
| Next.js | **Vite 8 + React 19 + React Router 7** (single-page app), deployed as Cloudflare static assets with SPA fallback |
| TypeScript | **JavaScript (JSX)**. Only the Supabase Edge Functions are TypeScript (Deno) |
| Next.js API routes / server actions | **None.** Server code is Supabase Edge Functions plus Postgres functions (RPC) |
| Existing AI | **None.** No AI tables, no provider code, no pgvector |

Decision (already taken earlier in this project, "Keep Vite + React"): **do not migrate to Next.js.** All AI server code goes in Supabase Edge Functions (Deno/TypeScript), which is where the service-role key already lives safely. The AI UI is plain React inside the existing `/app` shell. Migrating would rewrite 7,300 lines of working UI for no AI benefit.

## 2. What exists and works (by code review; live behaviour partly unverified)

- **Auth and roles:** Supabase Auth, `user_roles` (no client writes), role-based redirects, Cloudflare Turnstile support, route guards.
- **Multi-tenancy:** 31 tables, **RLS enabled on all 31** (the tenant tables enable it in a loop in `004_couple_app.sql`, easy to miss when grepping). 43 explicit policies plus per-table select/write policies from the loop. Membership helpers `is_wedding_member`, `is_couple`, `wedding_writable`, `has_feature` are `security definer` with `search_path = ''`.
- **Entitlements:** `plans.feature_keys` + `has_feature(wedding, key)` checked inside the database. Prices and limits come from the `plans` table.
- **Couple app (`/app`):** overview, checklist, budget, guests and RSVP, invitations (24 templates + custom designer), seating, vendors, timeline, memories, website settings, team, subscription, account.
- **Public:** homepage, pricing, templates gallery and demos, About, Terms, Privacy, public invitations `/w/:slug` with RSVP and guestbook popups, guest QR pass, check-in.
- **Super Admin (`/admin`):** 15 sections, generic CRUD (`ResourcePage`), audit log trigger.
- **Payments/email:** Edge Functions for checkout, Xendit and Stripe webhooks, cancellation, cron; email queue with templates. Written, never run against live providers.
- **SEO/AI visibility:** prerendered pages, sitemap, robots, `llms.txt`, `llms-full.txt`.

## 3. Gaps against the Nuptera vision

| Area | Gap |
|---|---|
| AI | Everything: provider layer, agents, tools, memory, approvals, command centre, admin AI section |
| Timeline | `timeline_events` has only `start_time`. **No end time or duration, so schedule-conflict detection is impossible** until one is added |
| Budget | `weddings.total_budget` and per-item `estimated_cost`/`actual_cost`/`paid_amount` exist. **No per-category allocation** ("allocated amounts") |
| Vendors | **No communication history table.** Quotations are a single number per vendor; no itemised quotation lines or documents to compare |
| Guests | Groups and `side` only; no family-relationship model; **no special-seating requirement field** (only `dietary`) |
| Tasks | No overdue-reminder job (RSVP reminders exist: `queue_rsvp_reminders`) |
| Vector search | `pgvector` is not enabled |
| Messaging | Email only (queue + Resend). No SMS/WhatsApp |
| Background jobs | One `cron` Edge Function driven by pg_cron/pg_net; no job table with retries |

## 4. Risks and known issues carried over

1. Nothing has been run against the live Supabase project from here; every migration is parse-checked only.
2. Guests' public RSVP/guestbook/photo endpoints rely on rate limits, not CAPTCHA.
3. Xendit has no true auto-renew; refunds are manual.
4. Supabase "Confirm email" was off at last check; built-in email sender is rate-limited.
5. No error-tracking service.
6. Terms and Privacy are drafts pending legal review. **The AI features add new personal-data processing** (conversations sent to a model provider): the Privacy Policy must be updated before launch.
7. Tests cover pure logic (21). There are **no automated RLS/integration tests that run in CI**; `supabase/tests/security_tests.sql` is manual.

## 5. AI-specific risks to design for

- Prompt injection through vendor quotations, guest messages, guestbook entries and uploaded files (all untrusted text already stored in the database).
- Cost: every message costs money; needs per-plan limits and a global kill switch.
- Wrong numbers: budget totals and RSVP counts must be computed in code, never by the model.
- External side effects (emails to guests/vendors): must go through the approval queue and the existing `email_queue`.

## 6. Security issues found

None new that are exploitable from the code reviewed. Existing items are listed in section 4.
