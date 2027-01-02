# Nuptera · Implementation roadmap

Principles: extend the existing Vite + React + Supabase app; no rewrite; each phase ships behind the `ai_enabled` platform setting (default **off**) so production keeps working; every phase is committed on its own branch and documented in `NUPTERA_IMPLEMENTATION_PROGRESS.md`.

| Phase | Scope | Status |
|---|---|---|
| A | Audit of repo, database and architecture (this folder) | **Done** |
| B | Nuptera branding and core improvements | **Rename done and merged.** Remaining core gaps (see audit §3) are folded into the phases that need them |
| C | AI foundation: tables + RLS, provider layer, tool registry, `ai-chat`, NIA | **In this branch** (see progress doc for exactly what works) |
| D | AI Command Center `/app/ai` | **Basic version in this branch**: chat, agent picker, approvals, usage |
| E | Specialised agents with NIA routing | Agents defined with prompts + tool allowlists in this branch; **automatic routing by NIA not built yet** |
| F | Tool registry + approval engine | Registry and approval engine in this branch for **create task** and **save memory**; sending messages and changing budgets/vendors/timeline are not wired |
| G | Persistent memory + pgvector | Built (branch `semantic-memory`, migration 012): memory notes can be added, edited and deleted by the couple, and the assistants find the notes closest in meaning to each question with pgvector; not yet run against a live database |
| H | Background automations (daily briefing, budget alerts, RSVP/vendor follow-ups, weekly report) | Built (branch `nuptera-ai`, migration 010); not yet run against a live database |
| I | Super Admin AI management (`/admin/ai`) | Built (branch `nuptera-ai`, migration 011); not yet run against a live database |
| J | Testing, hardening, cost controls | Unit tests with each phase; live RLS/integration tests need a test Supabase project |

## Data-model changes needed by later phases (not yet made)

- `timeline_events.end_time` (conflict detection needs a duration).
- `budget_categories` (allocated amount per category).
- `vendor_messages` (communication history) and `vendor_quotes` (itemised quotations).
- `guests.seating_notes`, optional `guest_relations`.
- `create extension vector` + `ai_memory_embeddings`.
- `ai_jobs`, `ai_recommendations`, `ai_feedback`.

## Decisions needed from the owner (blocking real use)

1. **AI provider account and monthly budget.** Calls cost money. The code supports OpenRouter (preferred) and Anthropic direct; you create the key and set a credit limit on it.
2. **Which plans include AI and how many messages per month.** Dev defaults: Basic 0, Pro 50, Premium 300. Editable in Admin → Plans.
3. **Privacy Policy update** before real couples use it: conversations are sent to the AI provider.
4. **Messaging channels** for guest/vendor outreach (email only today; SMS/WhatsApp need a provider and cost).
5. **Image generation** for LUMI (separate provider and cost). Not started.
