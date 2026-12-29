# Nuptera · AI tool registry

Implemented in `supabase/functions/_shared/ai/tools.ts`. Every tool receives a server-verified context (`weddingId`, `userId`, `conversationId`, `agentId`), reads only that wedding, returns at most 60 rows (`truncated: true` otherwise), wraps free text from the database in `<untrusted_data>`, and throws a generic `database_error` instead of leaking details.

| Tool | Purpose | Notes |
|---|---|---|
| `get_wedding_summary` | Profile plus exact counts for tasks, guests, vendors | days until the wedding computed in code |
| `get_tasks` | Checklist, optional status filter | open tasks first |
| `get_overdue_tasks` | Overdue open tasks | days overdue computed in code |
| `get_wedding_budget` | Totals, remaining, categories, payments due in 30 days | all arithmetic in code |
| `analyze_budget` | Alerts: over budget, category above estimate, 90 percent or more committed, payments due | |
| `get_expenses` | Budget line items | optional category |
| `get_guest_summary` | RSVP statistics, headcount, sides, dietary needs | |
| `find_pending_guests` | Guests who have not replied | names only; `has_email` and `has_phone` flags, never the values |
| `get_vendors` | Status, quotation, paid, outstanding, missing items | |
| `compare_quotations` | Lowest, highest and spread per category | states that inclusions are not recorded |
| `get_wedding_timeline` | Schedule in time order | |
| `detect_schedule_conflicts` | Same start time or same person | states that events have no duration |
| `get_memories` | Saved wedding memory | fenced as untrusted |
| `propose_create_task` | Creates an approval request for a task | validated, idempotent, at most 20 pending per wedding |
| `propose_save_memory` | Creates an approval request to remember a preference | same |

## Named in the master prompt but not built
`get_wedding_profile` (merged into the summary), `update_task`, `create_budget_draft`, `get_guest_list`, `analyze_quotation` (merged into `compare_quotations`), `draft_guest_message`, `draft_vendor_inquiry` and `create_timeline_draft` (the model writes drafts as plain text; nothing is stored or sent), and `generate_wedding_concept`, `generate_invitation_copy` and `generate_color_palette` (Lumi answers in text; there are no dedicated tools).

Input validation is hand-written (`validateAction`, JSON schemas given to the model with `additionalProperties: false`) rather than Zod, because the same logic runs unchanged in the Node test suite.
