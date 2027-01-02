# Nuptera · Implementation progress

## Phase A: audit: done (2026-12-29)
Completed: four audit/roadmap documents in `docs/`. Modified code: none. Migrations: none. Tests: n/a.
Key finding: the app is Vite + React (JavaScript) with Supabase Edge Functions, **not Next.js/TypeScript**; AI is built on the real stack.

## Phase B: branding: done and merged
All text, emails, SEO/AI files, favicon and share image say Nuptera. Migration 008 renames the stored site name.

## Review and database verification (2026-12-29)

Full review recorded in `docs/NUPTERA_REVIEW.md`. Headlines: all SQL now runs on a real Postgres 16 with pgvector via `npm run test:db`
(272 checks, including permissions and tenant isolation, all passing); one real bug found and fixed (admin charts skipped quiet days,
migration `013_ai_admin_series.sql`); five type errors fixed; all Edge Functions type-check. The earlier "SQL has not run on Postgres"
caveat no longer applies to the schema and functions. It still applies to Supabase Auth and Storage themselves, Deno, the embedding
model and the AI provider.

**New files:** `supabase/migrations/013_ai_admin_series.sql`, `tests/db/` (bootstrap, functional, security, runner, README), `docs/NUPTERA_REVIEW.md`.
**Modified:** `supabase/functions/_shared/ai/runner.ts`, `supabase/functions/_shared/ai/embeddings.ts`, `supabase/ALL_IN_ORDER.sql`, `package.json` (`test:db`), `tests/ai-admin.test.mjs`, `DEPLOYMENT.md`.

## Phase G (remainder): semantic memory: built on branch `semantic-memory` (2026-12-29)

**Completed**
- Migration `012_ai_semantic_memory.sql`: enables pgvector and adds `ai_memory_embeddings` (a search index, 384 numbers per note, rebuildable at any time), plus `ai_memories_to_embed`, `ai_store_embedding` and `ai_match_memories`. The index is closed to browsers (row-level security with no policies); the three functions are callable by the service role only.
- Embeddings come from Supabase's built-in `gte-small` model inside the Edge Function runtime, so note text is not sent to any extra company and there is no extra bill.
- `ai-chat` now shows the assistant the notes closest in meaning to the couple's question (plus a few of the newest), instead of just the newest 15. If the embedding model is unavailable, it silently falls back to the newest notes and chat still works.
- New read tool `search_memories`, available to all six assistants, for looking up a topic such as "colours" or "dietary".
- `cron` has a new `ai_embeddings` step that indexes new or edited notes, so the index stays current even for couples who haven't chatted lately.
- `/app/ai`, Wedding memory card: couples can now **edit** a note as well as add and delete (edited notes are re-indexed automatically).

**Modified files:** `supabase/functions/ai-chat/index.ts`, `supabase/functions/cron/index.ts`, `supabase/functions/_shared/ai/tools.ts`, `supabase/functions/_shared/ai/agents.ts`, `src/app/pages/AiCenter.jsx`, `supabase/ALL_IN_ORDER.sql`, docs and `DEPLOYMENT.md`.
**New files:** `supabase/migrations/012_ai_semantic_memory.sql`, `supabase/functions/_shared/ai/embeddings.ts`, `tests/ai-memory.test.mjs`.

**Tests performed:** 8 new tests (81 in total), all passing, using a fake database and a fake embedder: vectors are validated; new notes are embedded with their content hash and the store function never receives a wedding id; the closest note comes first without repeats; recall is scoped to one wedding; recall falls back to the newest notes when the model, the database or the embedder is missing; the new tool fences note text and works for every assistant; the SQL keeps the index closed, takes the wedding from the note row and rejects stale text. All SQL parses (430 statements). The edit flow was exercised in the browser against a stand-in database, with no console errors.

**Not verified:** the SQL has not run on Postgres; the `gte-small` model has not been run (Deno and the Supabase runtime are not available here), so the Edge Function code that calls it has never executed; the real quality of the matches is unknown. The fake embedder in the tests only proves the plumbing.

**Known limits:**
- Only saved memory notes are searched. Past conversations and uploaded documents are not indexed.
- `gte-small` is an English model, so notes written in Filipino or other languages will match less well. The newest-notes fallback still applies.
- Search compares exactly within one wedding (no approximate index), which is fast for the few hundred notes a couple has.

## Phase I: Super Admin AI management: built on branch `nuptera-ai` (2026-12-29)

**Completed**
- Migration `011_ai_admin.sql`: `admin_ai_overview`, `admin_ai_usage` (by wedding, agent or model), `admin_ai_jobs`, `admin_ai_retry_job`, `admin_ai_security`, all checking `is_super_admin()` in the database; a per-agent monthly cap per wedding (`ai_agents.monthly_cap_per_wedding`, enforced by `ai-chat` through `ai_agent_quota_ok`); a validated model name; an audit trigger on `ai_agents`.
- New page `/admin/ai` ("AI Management" in the admin sidebar) with five tabs:
  - **Overview:** on/off switch with confirmation, default model, requests, active users and weddings, tokens, estimated cost, average and 95th-percentile response time, error rate, blocked and rate-limited counts, daily charts, per-agent activity.
  - **Agents:** enable or disable, model, monthly cap per wedding, extra instructions (roles, safety rules and tool lists stay in code).
  - **Usage:** by wedding (with plan and this month's use against the plan allowance), by agent, by model.
  - **Jobs:** filter by status and retry failed jobs.
  - **Security:** why requests were blocked, failed and blocked requests, approval records and statuses, and problems applying approved changes.
- Admins can never read conversations, messages or memory: the reports return no text, and there is no admin policy on those tables.

**Modified files:** `supabase/functions/ai-chat/index.ts` (cap check), `src/admin/AdminLayout.jsx`, `src/App.jsx`, `src/app/pages/AiCenter.jsx` (message for the cap), `supabase/ALL_IN_ORDER.sql`, the AI docs and `DEPLOYMENT.md`.
**New files:** `supabase/migrations/011_ai_admin.sql`, `src/admin/pages/AiAdmin.jsx`, `tests/ai-admin.test.mjs`.

**Tests performed:** 10 new static tests, all passing: every admin function checks the super-admin role and is closed to anonymous users; the reports never touch conversation, message or memory tables; retrying is limited to failed jobs and logged; opening the security report is logged; agent edits are audited; model names and caps are validated; `ai-chat` enforces the cap before anything is created or sent to the model; the page never queries private tables. The migration parses as valid SQL. All five tabs were rendered against a stand-in database at 390 and 1440 px with no sideways overflow and no console errors, and the retry confirmation opens.

**Not verified:** the SQL has not run on Postgres, so the figures (percentiles, per-month counts, Manila-time day grouping) are untested there; the tests are static checks, not live permission tests with a non-admin user.

**Known limits:**
- "Tool execution logs" in the master prompt: individual tool calls are stored only inside private conversation messages, which admins cannot see, so the Security tab shows approval and execution events instead.
- Estimated cost shows $0 until the provider's per-million-token prices are set as function secrets.
- Per-plan limits are edited in Plans &amp; Pricing ("AI messages per month"); per-agent caps are per wedding, not platform-wide.
- Admins can retry failed jobs but not cancel queued ones.

## Phase H: background automations: built on branch `nuptera-ai` (2026-12-29)

**Completed**
- Migration `010_ai_automations.sql`: `ai_jobs` (durable, idempotent, retried with back-off) and `ai_recommendations`, with RLS and five service-role functions plus one couple-facing status function.
- `_shared/ai/automations.ts` (pure logic: daily briefing, budget alerts, RSVP and vendor follow-ups with copy-paste templates, schedule alerts, weekly report) and `_shared/ai/runner.ts` (claim, run, notify, finish). Wired into the existing `cron` function as the `ai_automations` step.
- `/app/ai` shows "From your assistants" with Copy message, Mark done and Dismiss.
- The automations use no AI model and send nothing outside Nuptera; they run only when `ai_enabled` is true and the plan includes `ai_copilot`.

**Modified files:** `supabase/functions/cron/index.ts`, `supabase/functions/_shared/ai/logic.ts` (exports two date helpers), `src/app/pages/AiCenter.jsx`, `supabase/ALL_IN_ORDER.sql`, the AI docs.
**New files:** `supabase/migrations/010_ai_automations.sql`, `supabase/functions/_shared/ai/{automations,runner}.ts`, `tests/ai-automations.test.mjs`.

**Tests performed:** 16 new unit tests, all passing: exact figures in briefings and the weekly report, no contact details in any output, week labels matching Postgres, stable and unique dedupe keys, the 12-item cap, scoping to the job's wedding, no duplicate notification on retry, a failed job is reported and writes nothing, nothing is queued before 06:00 Manila time. Migration 010 and `ALL_IN_ORDER.sql` parse as valid SQL. The new panel was rendered against a stand-in database at 390 and 1440 px (no sideways overflow).

**Not verified:** the SQL functions (`ai_enqueue_automations`, `ai_claim_jobs`, `ai_finish_job`) have not run on Postgres, so the `for update skip locked` claim, the retry timing and the ISO-week keys in SQL are untested there. The cron step has not been deployed or run.

**Known limits:** the weekly report cannot say what was completed this week (no completion date is stored); vendor and schedule checks are limited by the data (no event durations); there is no send action, so reminders are templates the couple copies; notifications are in-app only.

**Decisions needed:** whether approved reminders should ever be sent by Nuptera (and by which channel), and whether the briefing should also be emailed.

## Phases C-G foundation: built on branch `nuptera-ai` (2026-12-29)

**Completed**
- Migration `009_ai_foundation.sql`: 7 tables with RLS, `ai_status`, `ai_authorize` and `ai_resolve_action`, plan AI limits, and the `ai_enabled` switch (off by default).
- Edge Functions `ai-chat` and `ai-approve`, plus shared modules `_shared/ai/{logic,agents,provider,loop,tools}.ts`.
- Six agents (Nora, Penny, Vera, Gia, Lumi, Eli; first built as NIA and Budget, renamed in migration 020, ids unchanged) with their own prompts and tool allow-lists; 15 tools (13 read, 2 propose).
- Approval flow for **create task** and **save memory**; a wedding-memory panel; usage logging.
- UI: `/app/ai` AI Copilot page (chat, assistant picker, conversations, approvals, memory, activity, usage meter) and a sidebar link. The admin Plans form gets "AI messages per month".

**Modified files:** `src/App.jsx`, `src/app/AppLayout.jsx`, `src/admin/pages/Resources.jsx`, `supabase/ALL_IN_ORDER.sql`, `DEPLOYMENT.md`.
**New files:** `docs/*`, `src/app/pages/AiCenter.jsx`, `supabase/migrations/009_ai_foundation.sql`, `supabase/functions/{ai-chat,ai-approve,_shared/ai}/`, `tests/ai.test.mjs`.

**Tests performed**
- 26 new unit tests, all passing (47 in total): budget, RSVP and task arithmetic, text fencing, validation, idempotency, tool scoping to the verified wedding, provider retry, timeout and key handling, agent-loop limits and refusal of tools outside the allow-list.
- The migration and `ALL_IN_ORDER.sql` parse as valid SQL.
- The page was rendered against a stand-in database at 390, 768 and 1440 px with no sideways overflow; sending a message and approving a request worked against the stand-in.
- A test found and fixed one real bug: a tool returning nothing crashed the agent loop.

**Not verified (cannot be from the development sandbox)**
- The SQL functions have not been executed on Postgres.
- The Edge Functions have not been type-checked or deployed (no Deno here).
- Nothing has been called against the real AI provider.
- RLS has not been tested on a live database.

**Known issues and not built**
- Streaming, automatic NIA routing, image generation. (Background jobs, admin AI pages and semantic memory were built in later phases, see above.)
- Tools that edit budget, vendor or timeline records; sending any message.
- On small screens the chat is placed first with CSS ordering, so keyboard tab order differs from the visual order.

**Decisions needed from the owner**
- Which AI provider account to use and what monthly spending limit to set at the provider.
- Which plans include the AI Copilot and the message caps (development defaults are Basic 0, Pro 50, Premium 300).
- Approve updating the Privacy Policy to say conversations are sent to the AI provider (needed before switching it on).
- Whether and how reminders may be sent after approval (email only, or other channels).
- Whether to pay for image generation for Lumi.

## Guest upload slots (2026-12-29)

Closed the open anonymous upload rule found in the review (`docs/NUPTERA_REVIEW.md`, observation 1). **New:** `supabase/migrations/014_guest_upload_slots.sql`
(table `guest_upload_slots`, functions `request_guest_photo_upload` and `guest_slot_open`, a replaced storage rule and a stricter `register_guest_photo`).
**Modified:** `src/components/invitation/GuestbookPanel.jsx` (requests a slot first, clearer messages), `supabase/ALL_IN_ORDER.sql`, `tests/db/security.sql`
(new section F, 22 checks) and `tests/db/bootstrap.sql` (adds Supabase's unique file-name index to the stand-in). Database suite: 294 checks pass.
Not verified: the real Supabase Storage service enforcing the rule from the browser SDK, and the visitor-address header that the per-visitor limit reads.

## CAPTCHA on guest uploads (2026-12-29)

Guest photo slots are now issued only by the new `guest-photo-slot` Edge Function after it verifies a Cloudflare Turnstile token server-side
(`_shared/turnstile.ts`); `request_guest_photo_upload(slug, ip)` is service-role only, so the widget cannot be skipped by calling the database directly.
**New:** `supabase/migrations/015_guest_upload_captcha.sql`, `supabase/functions/guest-photo-slot/`, `supabase/functions/_shared/turnstile.ts`, `tests/turnstile.test.mjs`.
**Modified:** `GuestbookPanel.jsx` (widget and function call), `supabase/config.toml`, `supabase/ALL_IN_ORDER.sql`, `tests/db/security.sql` (299 database checks pass), docs.
Not verified: the Edge Function running on Deno, a real Cloudflare verification, and the visitor-address headers on Supabase.

## Admin: All Users, Inquiries and admin sign-in (2026-12-29)

**New:** `supabase/migrations/016_admin_users_inquiries.sql` (`admin_users()` report of every account with its roles; `contact_inquiries` table with super-admin-only RLS and audit logging;
service-role-only `submit_inquiry` with validation, a per-address limit of 5 an hour and de-duplication), `supabase/functions/contact-inquiry/` (honeypot, Turnstile, then the database),
`src/pages/Contact.jsx` (public `/contact`), `src/pages/AdminLogin.jsx` (`/admin/login`), `src/admin/pages/Users.jsx`, an Inquiries page in `Resources.jsx`, `tests/admin-inquiries.test.mjs`.
**Modified:** admin sidebar and routes, the route guard (signed-out visitors to `/admin` go to `/admin/login`), admin sign-out, the footer Contact link (now `/contact`), `tests/db/security.sql` (324 database checks pass).
Not verified: the Edge Function on Deno, a real Cloudflare check, and a real sign-in on `/admin/login` (the browser checks used stand-in data). No email notification for new inquiries yet.

## Admin redesign: a simpler CRM-style workspace (2026-12-29)

The admin area was rebuilt around what an operator does each day, with its layout (not its assets or text) modelled on a CRM dashboard.
**New:** `supabase/migrations/017_admin_attention.sql` (`admin_attention()`: five counts only, super-admin only), `src/admin/nav.js` (the grouped sidebar and top-bar titles),
`src/admin/AdminIcons.jsx`, `tests/admin-nav.test.mjs`.
**Rewritten:** `src/admin/AdminLayout.jsx` (light sidebar in groups: Inbox, People, Revenue, Content, Insights, System; counts on Inquiries, Support tickets and Subscriptions; collapsible groups;
top bar with a title, user search that opens All users filtered, a bell with the total needing attention, an account menu; phone drawer) and `src/admin/pages/Overview.jsx`
(four KPI cards with month-on-month change and a small trend, revenue with 3M/6M/1Y tabs, a "Needs your attention" list that links to the right page, recent sign-ups, latest inquiries, plan and trial charts).
**Modified:** card styling in `ui.jsx`, `Charts.jsx` (area and sparkline helpers), `DataTable.jsx` (an `initialSearch` prop) and `Users.jsx` (reads `?q=`), `tests/db/security.sql` (section H, 8 checks; 332 database checks pass),
`tests/admin-inquiries.test.mjs`. Every existing admin page and route is unchanged, and no server-side permission was loosened.
Checked in a browser against stand-in data at 1440px and 375px: all 18 admin pages load with no sideways scrolling or console errors, and the range tabs, search, group collapse, account menu and phone drawer work.
Not verified: a real super-admin sign-in against Supabase, and the drawer slide animation (the browser pane was hidden, so transitions did not run; the open and closed positions were checked with the transition off).
Limits: the KPI change figures compare the last two months of the existing 12-month series, so they are rough early in a month. The search box searches users only.

## Homepage hero: sliding showcase and motion (2027-01-02)

The flat hero panel is replaced by a sliding showcase of eight real invitation designs from the template library (Romantic Floral, Crimson Gold, Boho Sunset, Midnight Stars, Pearl Ivory, Baroque Gold, Watercolor Blush, Tropical Palms),
so the "images" are the product itself. **New:** `src/components/landing/HeroShowcase.jsx`, `tests/hero-showcase.test.mjs`. **Modified:** `src/components/landing/Hero.jsx`, `src/index.css` (hero keyframes and a reduced-motion block).
- **Slider:** a fanned stack with the front card centred and neighbours behind it. It advances every 3.8 seconds; arrows, dots, the arrow keys, a swipe and a click on a side card all work; hovering or focusing pauses it (touch does not), and it wraps around. Each slide shows its name and a "View this design" link.
- **Motion:** the headline lines and buttons rise in one after another, "Beautifully" carries a slow gold shimmer, the front card bobs with a light sheen, petals drift down, the leaves sway, soft background glows breathe, the dashboard and phone mock-ups float and follow the mouse slightly, and the main button glints.
- **Accessibility:** under "reduce motion" the slider does not auto-advance and every animation is off (covered by a test). The carousel is keyboard-operable and labelled.
- **Phones:** the dashboard and phone overlays are hidden below 640px so the invitation cards are not covered; tablet and desktop show everything.
- **Fixed while building:** the cards were centred twice (a Tailwind class plus the inline transform), which pushed them half a card to the left; caught by measuring, covered by a test.
Checked in a browser at 1440, 768 and 375px: no sideways scrolling, no console errors, and autoplay, arrows, dots, keys, swipe, side-card click, hover pause and wrap-around all work. 101 unit tests pass.
Not verified: the slide and petal animations as a moving picture (the browser pane was hidden, which freezes transitions; positions were measured with transitions off), and real-photo slides. To use real couple photos instead, drop images in `public/images/` and add them as slides.

## Homepage dashboard preview: tab-by-tab animation (2027-01-02)

The "Everything at a glance" section now shows a dashboard that walks through each of its sidebar tabs by itself, every 4.6 seconds: Overview, Checklist, Budget, Guests, Invitations and Seating.
**New:** `src/components/landing/AnimatedDashboard.jsx`, `tests/dashboard-tabs.test.mjs`. **Modified:** `src/components/landing/DashboardPreview.jsx`, `src/index.css` (dashboard keyframes and a reduced-motion block).
The hero keeps its own small `DashboardMock`. The "Illustrative sample data." caption is removed, as requested.
- **Per tab:** Overview counts its numbers up and fills the progress bar; Checklist ticks tasks off one by one; Budget grows its category bars; Guests fills the RSVP bar and lists guests with status chips; Invitations shows an invitation card with a live link that types in and a QR code that pops in; Seating fills seats around six tables.
- **Controls:** a sliding highlight follows the active tab; the tabs are real buttons (click, or the arrow keys, which move focus too); hovering or focusing pauses it; a thin gold bar shows the time left on the current tab.
- **The list on the left** lights up the items that belong to the tab on screen (for example "Budget overview" on Budget).
- **Phones:** the sidebar becomes a scrolling strip of tab pills above the panel.
- **Reduced motion:** no auto-advance and every animation off (covered by a test); numbers show their final values straight away.
The figures on the tabs are sample data and agree with one another (142 of 180 replied = 78.9%; 118 + 24 = 142; category spend adds up to ₱510,000 of ₱850,000), but with the caption gone nothing on the page says they are examples.
Checked in a browser at 1440 and 375px: all six tabs render with no clipping, no sideways scrolling and no console errors; autoplay order, wrap-around, hover pause, resume and keyboard navigation work. Fixed while building: the phone layout was 110px too wide (the tab strip held the grid column open), and the tab buttons briefly had duplicate ids.
Not verified: the animations as moving video (the browser pane was hidden at times, which freezes animation; settled states were checked after the delays). 109 unit tests pass.

## Fuller wedding checklist, shown on one page (2027-01-02)

Couples now start with about 80 recommended tasks instead of 18, and the Checklist shows every task on one page (no paging).
**New:** `supabase/migrations/018_checklist.sql`, `tests/checklist.test.mjs`. **Modified:** `src/app/pages/Checklist.jsx`, `src/admin/DataTable.jsx`, `src/admin/ResourcePage.jsx` (both gain an optional `paginate` prop; everything else still pages), `src/admin/fmt.js`, `tests/db/functional.sql`, `supabase/ALL_IN_ORDER.sql`, `DEPLOYMENT.md`.
- **The list:** 81 tasks in 14 groups (Planning, Guests, Venue, Ceremony, Reception, Vendors, Attire, Beauty, Invitations, Logistics, Legal, Honeymoon, Wedding day, After the wedding). Each has a priority, a short tip, and a due date counted back from the wedding day, from about a year ahead to about two months after.
- **Dates:** if a task's ideal date has already passed (a short engagement) it is moved to one, two or three weeks from today by priority, and never past the wedding day, rather than being created overdue.
- **Existing weddings:** `add_recommended_tasks(wedding)` (couple members only, only while the wedding is writable) adds what is missing. Each task has a `source_key`, so nothing is duplicated, renamed tasks are recognised, and the couple's own tasks are never touched. A recommended task that was deleted will come back when the button is pressed. The migration keys the original 18 tasks by title.
- **Page:** all rows on one page, filter chips with counts (All, To do, In progress, Overdue, Done), a category filter, the tip under each task, the deadline with how far away it is, and overdue tasks in red.
- **Also fixed:** a date-only value such as a deadline was read as UTC, so in time zones behind UTC it could show the day before; `dateFmt` now reads it as a calendar date.
- **Legal tasks:** the marriage licence, documents, seminars and certificate tasks describe Philippine practice (PSA birth certificate and CENOMAR, seminars, 10-day posting, 120-day validity) and say so. They were written from general knowledge and need checking with a local civil registrar, and changing for any other country.
- **Checks:** 357 database checks (25 new, on a real Postgres) and 119 unit tests pass; the build succeeds. Browser-checked at 1440 and 375px against sample data: 81 rows, no pager, filters, category, the add button and its message, no sideways scrolling.
- **Not verified:** the new SQL on Supabase itself (it ran on a throwaway Postgres 16), and the page against your real data.

## OpenRouter as the AI provider (2027-01-02)

The AI Copilot now calls models through OpenRouter (one key, many models). Anthropic direct still works if only that key is set.
**New:** `supabase/migrations/019_ai_model_names.sql`, `supabase/UPGRADE_009_TO_021.sql` (migrations 009 to 019 in one paste), `tests/openrouter.test.mjs`. **Modified:** `supabase/functions/_shared/ai/provider.ts`, `loop.ts`, `supabase/functions/ai-chat/index.ts`, `src/admin/pages/AiAdmin.jsx`, `tests/db/run.py`, `tests/db/functional.sql`, `tests/ai-admin.test.mjs`, `tests/checklist.test.mjs`, `DEPLOYMENT.md`, the AI docs.
- **Provider:** `openRouterProvider` translates between the internal message format and OpenRouter's, including tool calls. It retries rate limits and server errors (also an error body sent with HTTP 200), never retries a bad key or missing credit, and never puts the key in a body or an error message.
- **Privacy and reliability:** each request asks for providers that support tools and do not store prompts or train on them (`data_collection: deny`). `OPENROUTER_ALLOW_DATA_COLLECTION=true` switches that off.
- **Cost:** OpenRouter reports the real cost of each call; it is stored instead of the estimate. Without it the `AI_PRICE_*` settings still apply.
- **Models:** default `anthropic/claude-sonnet-5.6`. `resolveModel` takes the agent's model, then `AI_MODEL`, then the platform setting, and skips any name written for the other provider (the old seeded `claude-sonnet-5-6` is skipped on OpenRouter). Migration 019 lets model names contain `/` (the old rule refused them) and updates the untouched seeded default.
- **Choosing the provider:** `OPENROUTER_API_KEY` if set, else `ANTHROPIC_API_KEY`, else the AI reports "not configured".
- **Upgrade file:** `UPGRADE_009_TO_021.sql` is for a database at migration 008. The database tests apply it on top of a database at 008 and check it produces the same tables, functions, policies and buckets as the migrations.
- **Checks:** 364 database checks (7 new, plus the upgrade step) and 141 unit tests pass; the provider, loop and logic files type-check in strict mode. The OpenRouter request and response shapes follow OpenRouter's documented OpenAI-compatible API and were tested with a stand-in, not a live call.
- **Not verified:** a real call to OpenRouter, `ai-chat` running on Deno (its small edit could not be type-checked here), and whether the chosen models return tool calls in your region and account.

## Admin: wedding detail page (2027-01-02)

Rows on Admin → Weddings are now clickable and open a page for that wedding.
**New:** `supabase/migrations/021_admin_wedding_detail.sql`, `src/admin/pages/WeddingDetail.jsx`, `src/admin/weddingLinks.js`, `tests/admin-wedding-detail.test.mjs`. **Modified:** `src/admin/pages/Weddings.jsx`, `src/admin/DataTable.jsx` (optional `onRowClick`), `src/App.jsx` (route `/admin/weddings/:id`), the combined and upgrade SQL (`UPGRADE_009_TO_021.sql` replaces `UPGRADE_009_TO_020.sql`), `tests/db/security.sql`, `tests/assistant-names.test.mjs`, `DEPLOYMENT.md`.
- **Page:** shows the invitation website and RSVP links (copy and open buttons, and a note when the couple has not published), the template and RSVP settings, the wedding details, owner and plan, team, and totals for guests and RSVP, checklist, budget, vendors, timeline, seating and guestbook. Suspend or reactivate is on the page too.
- **Privacy:** `admin_wedding_detail(uuid)` returns totals only, never guest names, contact details, RSVP messages, vendor names, notes or tokens. Super admin only, checked inside the function; anonymous users and couples (even for their own wedding) are refused.
- **Table:** the whole row is clickable and the couple name is a real link. Clicks on links, buttons and fields inside a row (such as Suspend) do not navigate.
- **Checks:** 379 database checks (10 new) and 169 unit tests pass. The two pages were exercised in a browser against stand-in data at desktop and phone width: row click, name link, Suspend and Reactivate, published and unpublished states. That found and fixed one real issue, a long email address widening the cards on a phone.
- **Not verified:** the new SQL on a real Supabase project, and the Copy link button (the test pane blocks clipboard access, so only its error message was seen).

## AI memory suggestions and a real activity feed (2027-01-02)

The assistants now suggest memory notes, and Recent activity lists what actually happened.
**New:** `src/lib/aiSuggest.js`, `src/lib/aiActivity.js`, `tests/ai-memory-activity.test.mjs`. **Modified:** `src/app/pages/AiCenter.jsx`, `supabase/functions/_shared/ai/agents.ts` (shared rules), `supabase/functions/_shared/ai/provider.ts` (`clientErrorFor`), `supabase/functions/ai-chat/index.ts`, `DEPLOYMENT.md`. No database change.
- **Assistants suggest on their own:** the shared rules tell every assistant to call `propose_save_memory` in the same reply when the couple states or agrees to something lasting (theme, colours, style, must-haves, dislikes, budget priorities): one short sentence each, at most three per reply, skipping notes already saved and never for small talk. Proposals still need the couple's approval, so nothing is saved silently.
- **Memory card:** one-click notes built from the couple's own wedding profile (style, venue, guest count, budget; hidden once saved, plus Save all), and an "Ask <assistant> to suggest notes" button that sends a fixed request through the normal chat so the assistant proposes notes.
- **Recent activity:** chats, assistant suggestions still waiting, decisions (executed, rejected, expired, failed), saved notes (marked "AI suggestion" or "you") and briefings, newest first, ten at a time.
- **Failures:** a model timeout and a rate limit (HTTP 429) now show their own message to couples. Every other failure keeps the generic message; the exact code is in the admin usage log (Admin → AI Management → Security).
- **Checks:** 189 unit tests (9 new) and a strict type check of the shared AI files pass. The page was exercised in a browser against stand-in data at desktop and phone width: suggestions, Save, Save all, the ask button and the activity list.
- **Not verified:** whether a real model calls the memory tool when it should (that needs a live call after `ai-chat` is redeployed), and why Lumi failed in the owner's screenshot (the reason is only in the live usage log).

## Self-repair for a stale stylesheet after a deploy (2027-01-02)

The invitation page showed unstyled in the owner's browser: the console said the stylesheet was refused because it arrived as `text/html`. The live server was correct when checked minutes later (`text/css`, same file as `main`), so the browser had been handed the HTML "not found" page for the stylesheet address while a deploy was going live, and kept it (the `/assets/*` cache rule is 5 minutes).
**New:** `public/heal.js`, `tests/heal.test.mjs`. **Modified:** `index.html` (loads the script first in the head, so all 31 built pages get it), `DEPLOYMENT.md`.
- **Behaviour:** when a stylesheet or script under `/assets/` on this site fails to load, the script fetches it again with `cache: 'reload'` (which also replaces the bad cached copy), waits 2s, 5s and 10s between tries, and reloads once a response with the right content type arrives. At most two reloads per visit and one repair per address, so it cannot loop. It ignores other sites' files, fonts, icons and images, and does nothing when everything loads.
- **Checks:** 197 unit tests (8 new, running the real script against a fake browser), build, 0 audit vulnerabilities. A local test server that answered the stylesheet with HTML for its first two requests, with the `nosniff` header the real site sends, reproduced the exact console error; the page then repaired itself and reloaded once, styled.
- **Not verified:** a real Cloudflare deploy window (it can only be seen during one). The script cannot help a browser that loaded the old page without it, so a visitor who is stuck now still needs a hard refresh or to wait out the 5-minute cache.

## Site health audit, error fixes and self-sustaining tooling (2027-01-02)

**Found by the audit:** (1) every template demo page (`/templates/preview/*`, also linked from the homepage slider) crashed to the error screen on the live site: `TemplateDemo` called `useSeo(t ? ...)` before `const t` was declared (fixed and shipped separately as a hotfix); (2) the live Terms, Privacy, About and AI files published a contact email at `everafter.com` and the company name "Everafter", from old Cloudflare Pages variables; (3) no analytics or search-engine verification was set; (4) no CI, no automated dependency updates, and the paste-into-Supabase SQL files were maintained by hand; (5) missing database updates showed "could not find the function ..." with no hint what to run; (6) couples had no self-service way to ask for their data or deletion.
**New:** `src/data/siteEnv.js`, `src/lib/analytics.js`, `src/lib/dbSetup.js`, `src/lib/dataRequests.js`, `src/admin/systemChecks.js`, `src/admin/pages/SystemCheck.jsx`, `supabase/migrations/022_schema_check.sql`, `scripts/build-sql.mjs`, `supabase/UPGRADE_FROM_008.sql` (replaces `UPGRADE_009_TO_021.sql`; same content, a stable name, regenerated for every migration), `.github/workflows/ci.yml`, `.github/dependabot.yml`, `docs/UPGRADING.md`, tests `site-env`, `system-check`, `sql-bundles`, `ops`, `template-demo`. **Modified:** `src/lib/site.js`, `src/lib/supabase.js` (friendly database errors), `src/main.jsx`, `scripts/prerender.mjs`, `src/data/legal.js`, `public/_headers`, `src/App.jsx`, `src/admin/nav.js`, `src/admin/ui.jsx`, `src/app/pages/AccountSettings.jsx`, `tests/db/*`, `package.json`, `.env.example`, `.oxlintrc.json`, `DEPLOYMENT.md`.
- **Old brand values can no longer be published:** anything containing "EverAfter" and any invalid email is ignored and the build warns. A build with the old live values produced no "Everafter" anywhere.
- **System check (admin):** migrations marked Applied, Not run, Partly applied or Cannot be checked, Edge Functions checked with a harmless browser preflight (six of them; the webhooks and `cron` cannot be checked from a browser), and the build settings. The database function only reports which named objects exist and refuses non-admins, odd names and more than 200 probes.
- **Self-sustaining:** `npm run build:sql` keeps the two SQL bundles exact (a test fails if they drift or a migration is numbered wrongly or is not re-runnable); a test checks every object listed in `dbSetup.js` against the migration that creates it; CI runs lint, tests, build, audit and the database tests on every pull request; Dependabot opens grouped weekly updates and never takes a major version; `npm run build` lints `src` first so a crash-causing mistake stops a deploy.
- **Privacy:** Account settings has "Request a copy of my data" and "Request account deletion". They create a support ticket after a confirmation; nothing is deleted automatically.
- **Analytics:** optional, cookieless, off unless `VITE_CF_ANALYTICS_TOKEN` is set, never on `/app` or `/admin`; the content policy allows only Cloudflare's two hosts; the privacy text mentions it only when on.
- **Checks:** 220 unit tests, 387 database checks on real Postgres 16 (including the bundles applied to fresh and upgraded databases), build, 0 audit vulnerabilities. The System check page and the data-request dialog were driven in a browser with stand-in data at desktop and phone width (no horizontal overflow).
- **Not verified:** the CI workflow (first run happens on GitHub; its YAML parses), a real Cloudflare Web Analytics token, and System check against your real project (it needs an admin login; the page logic ran against stand-in data and the function ran on real Postgres).
- **Known gaps:** no error-monitoring service; no two-factor sign-in; unknown web addresses return HTTP 200 (single-page app); the monthly AI allowance check is not atomic.

