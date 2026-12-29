# Nuptera: full review (2026-12-29)

Scope: everything merged to `main` up to the semantic-memory pull request, with the AI Copilot, its admin pages and the
earlier phases (homepage, auth, admin, couple app, integrations).

## What was run

| Check | Result |
|---|---|
| Unit tests (`npm test`) | 82 pass |
| Production build and prerender | passes (31 pages) |
| Dependency audit (production) | 0 vulnerabilities |
| Clean install (`npm ci`) | passes |
| TypeScript check of all 8 Edge Functions and the shared AI code (plain `tsc`, with stand-ins for Deno) | 0 errors after the fixes below |
| **All SQL on a real Postgres 16 with pgvector** (`npm run test:db`) | 14 files apply cleanly, twice; the combined `ALL_IN_ORDER.sql` produces identical objects; **272 behaviour and permission checks pass** |
| Live site | all pages, SEO and AI files respond; HSTS, CSP, `X-Frame-Options: DENY`, `nosniff`, referrer and permissions policies present; assets re-validate every 5 minutes; the latest merges are deployed |

The database checks run as four roles (owner, `service_role`, a signed-in couple or admin, an anonymous visitor) and cover:
tenant isolation on every AI table and the core tables, closed functions (anonymous and signed-in users cannot call the
service-only ones), the approval engine (approve, reject, expire, approve twice, approve after reject, lapsed plan,
non-member, bad data, unsupported action types), semantic memory (stale hashes, wrong wedding, wrong vector size, cascade
delete), automations (enqueue, claim, retry back-off, last-attempt failure), admin reports and controls (guards, audit log,
validation), per-agent caps, privilege escalation attempts (plans, roles, subscriptions, owners, protected columns), member
management, storage buckets, and guest-link tokens.

## Found and fixed

1. **Admin AI overview charts skipped quiet days.** The daily series only had points for days with usage, so a quiet month
   drew a one- or two-point chart. Migration `013_ai_admin_series.sql` fills every day of the period, and the totals now use
   the same window. Found only by running the SQL on a real database.
2. **Five TypeScript type errors** in `runner.ts` (untyped helper) and `embeddings.ts` (optional id). No runtime effect, but
   Deno could have flagged them at deploy.

No security flaw was found: no cross-couple read or write, no privilege escalation, no function callable by the wrong role,
and administrators cannot read conversations, messages, memory or task details.

## Observations that need a decision (not changed)

1. **Guest photo uploads were open to anyone. FIXED in migration 014** (`guest-upload-slots` branch). Guests now request a
   one-time, 15-minute upload slot (10 per visitor address per hour, 200 per wedding per day, at most 300 guest photos per
   wedding); storage accepts only that exact file name, and registering the photo uses the slot up. Migration 015 then put the
   slot behind the Cloudflare Turnstile check (`guest-photo-slot` Edge Function; the database function is service-role only). Still open: a slot that is requested and uploaded but never registered leaves one orphan file (bounded by
   the same limits); guest photos are visible immediately, with no couple approval step.
2. **Unknown invitation links return HTTP 200** (the site is a single-page app). Invitation pages are marked `noindex`, so
   search is unaffected, but uptime tools cannot tell a missing page from a real one.
3. **The monthly AI allowance check is not atomic.** Two messages sent at the same instant at the limit can both pass, so a
   couple could exceed the allowance by a message or two.
4. **Owners can test whether an email is registered** through "add team member" (`user_not_found` versus success). Low risk.
5. **Usage records outlive a deleted wedding** (the wedding link is cleared; they hold only counts, tokens and error codes).
   Mention it in the Privacy Policy if you keep them.

## Still not verified (needs your Supabase project, accounts or a staging environment)

- Edge Functions actually running on Deno, and the `gte-small` embedding model (semantic memory falls back to the newest
  notes if it is unavailable).
- Real AI provider calls, token counts and cost figures.
- Supabase Auth itself (real sign-in, email confirmation, JWT handling), the Storage service, and CAPTCHA enforcement.
- Xendit and Stripe payments and webhooks, and email delivery.
- Load: nothing here measures behaviour with many users.
- The Privacy Policy still needs to say that conversations go to the AI provider before the AI is switched on, and a lawyer
  should read the Terms and Privacy pages.
