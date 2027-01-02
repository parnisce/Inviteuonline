# Nuptera · Current architecture (as of Phase A)

## Runtime

```
Browser (React 19 SPA, Vite build)
  ├─ @supabase/supabase-js  → Auth, PostgREST (RLS), Storage, RPC (security-definer functions)
  └─ fetch → Supabase Edge Functions (Deno/TS): create-checkout, cancel-subscription,
             xendit-webhook, stripe-webhook, cron      (service role key lives only here)
Cloudflare: serves dist/ (static + prerendered public pages, SPA fallback), _headers CSP
Postgres (Supabase): 31 tables, 51 public functions, 2 storage buckets (+ private), pg_cron/pg_net for cron
```

- **Build:** `vite build && node scripts/prerender.mjs` (writes 31 static pages, sitemap, robots, llms files; reads public plans at build time).
- **Source layout:** `src/pages` (public + auth), `src/app` (couple workspace, `/app/*`), `src/admin` (`/admin/*`), `src/components` (landing, invitation renderer, auth), `src/data` (templates, SEO, legal, about), `src/lib` (supabase client, auth, SEO, images, site config).
- **Routing:** React Router 7; guards `RequireRole`; couple app mounts under `/app` with `AppLayout` (sidebar), admin under `/admin` with `AdminLayout`.
- **Server logic:** (1) RLS policies, (2) `security definer` RPCs for anonymous/guest flows, (3) Edge Functions for anything needing secrets or external APIs.

## Data model (public schema)

Identity: `profiles`, `user_roles`. Tenancy: `weddings` (owner, partner names, date, venue, style, estimated guests, total budget, slug, status), `wedding_members` (owner/partner/coordinator/checkin).
Planning: `tasks`, `budget_items`, `vendors`, `vendor_payments`, `timeline_events`, `seating_tables`.
Guests: `guest_groups`, `guests` (rsvp_status, invitation_status, meal, dietary, token), `rsvp_questions`, `qr_passes`, `check_ins`.
Invitation: `wedding_websites` (template, content jsonb, theme jsonb, rsvp settings, published), `invitation_templates`, `guestbook_messages`, `wedding_media`.
Billing/admin: `plans`, `subscriptions`, `subscription_events`, `payments`, `promo_codes`, `platform_settings`, `announcements`, `support_tickets`, `admin_logs`, `notifications`, `email_queue`, `rate_limits`.

## Authorization model

- `is_super_admin()` gates admin tables. `is_wedding_member(w, roles)` gates tenant tables: select for owner/partner/coordinator, write for owner/partner only (and only while `wedding_writable`, i.e. subscription state allows it).
- `has_feature(w, key)` gates plan features inside RLS/RPCs.
- Edge Functions authenticate the caller from the `Authorization` header with `requireUser`, then use a service-role client. **They must re-check membership themselves** (the service role bypasses RLS). The AI function follows this rule.

## Where AI will plug in

| Concern | Placement |
|---|---|
| Model calls, tool loop, approvals | New Edge Function `ai-chat` (+ `ai-approve`), service role, membership re-checked per request |
| Tool registry | `supabase/functions/_shared/ai/tools.ts` (pure functions, unit-tested) |
| Provider layer | `supabase/functions/_shared/ai/provider.ts` (OpenRouter and Anthropic direct, behind one interface) |
| Storage | New `ai_*` tables with RLS (migration 009) |
| UI | `src/app/pages/AiCenter.jsx` at `/app/ai`; admin section `/admin/ai` later |
