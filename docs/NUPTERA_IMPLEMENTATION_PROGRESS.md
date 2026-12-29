# Nuptera · Implementation progress

## Phase A: audit: done (2026-12-29)
Completed: four audit/roadmap documents in `docs/`. Modified code: none. Migrations: none. Tests: n/a.
Key finding: the app is Vite + React (JavaScript) with Supabase Edge Functions, **not Next.js/TypeScript**; AI is built on the real stack.

## Phase B: branding: done and merged
All text, emails, SEO/AI files, favicon and share image say Nuptera. Migration 008 renames the stored site name.

## Phases C-G foundation: built on branch `nuptera-ai` (2026-12-29)

**Completed**
- Migration `009_ai_foundation.sql`: 7 tables with RLS, `ai_status`, `ai_authorize` and `ai_resolve_action`, plan AI limits, and the `ai_enabled` switch (off by default).
- Edge Functions `ai-chat` and `ai-approve`, plus shared modules `_shared/ai/{logic,agents,provider,loop,tools}.ts`.
- Six agents (NIA, Budget, Vera, Gia, Lumi, Eli) with their own prompts and tool allow-lists; 15 tools (13 read, 2 propose).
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
- Streaming, automatic NIA routing, pgvector semantic memory, image generation, background jobs (Phase H), admin AI pages (Phase I).
- Tools that edit budget, vendor or timeline records; sending any message.
- On small screens the chat is placed first with CSS ordering, so keyboard tab order differs from the visual order.

**Decisions needed from the owner**
- Which AI provider account to use and what monthly spending limit to set at the provider.
- Which plans include the AI Copilot and the message caps (development defaults are Basic 0, Pro 50, Premium 300).
- Approve updating the Privacy Policy to say conversations are sent to the AI provider (needed before switching it on).
- Whether and how reminders may be sent after approval (email only, or other channels).
- Whether to pay for image generation for Lumi.
