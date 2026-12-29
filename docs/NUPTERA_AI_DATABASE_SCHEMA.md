# Nuptera · AI database schema (migration `009_ai_foundation.sql`)

| Table | Purpose | Who can read | Who can write |
|---|---|---|---|
| `ai_agents` | Six agents: display text, enabled flag, model override, admin extras | any signed-in user | super admin |
| `ai_conversations` | One chat thread (wedding, user, agent, title) | the user who started it, while still a couple member | Edge Function; the user may delete their own |
| `ai_messages` | `user`, `assistant` and `tool` messages | owner of the conversation | Edge Function only |
| `ai_action_requests` | AI proposals awaiting a decision: type, payload, status, expiry, idempotency key | owner or partner of the wedding | Edge Function only; status changes only through `ai_resolve_action` |
| `ai_execution_logs` | Audit trail: proposed, approved, rejected, expired, executed, failed, blocked | couple of the wedding; super admin | database and Edge Functions only |
| `ai_usage_logs` | Tokens, estimated cost, duration, status per request. No message text | super admin | Edge Function only |
| `ai_memory` | What Nuptera remembers (kind, content, source user or ai) | couple | couple may add (source `user`), edit and delete; AI entries arrive only through an approved request |

## Other changes
- `plans.ai_monthly_messages` (development defaults: Basic 0, Pro 50, Premium 300).
- Feature key `ai_copilot` on Pro and Premium.
- Platform settings `ai_enabled` (**false**) and `ai_default_model`.

## Functions
- `ai_status(wedding)`: used by the page, couple only.
- `ai_authorize(user, wedding)` and `ai_resolve_action(action, user, decision)`: **service role only**.
- `ai_owns_conversation(id)`: policy helper.

## Constraints
Status and role checks, length limits, `unique (wedding_id, idempotency_key)` and indexes on wedding, conversation and time. Insert, update and delete are revoked from the browser role on every table the AI or approval flow owns.

## Automations (migration `010_ai_automations.sql`)
| Table | Purpose | Who can read | Who can write |
|---|---|---|---|
| `ai_recommendations` | Briefings, alerts, follow-ups and weekly reports: kind, severity, title, body, optional copy-paste `draft`, `dedupe_key`, status open, dismissed or done | couple of the wedding | Edge Function only; the couple can change only the status, through `ai_set_recommendation_status` |
| `ai_jobs` | Durable queue: kind, period key, status, attempts, run-after, last error, result. `unique (wedding_id, kind, period_key)` | super admin | database functions only |

Functions (service role only): `ai_enqueue_automations`, `ai_claim_jobs`, `ai_finish_job`, `ai_prune_automations` (removes finished jobs after 60 days and closed recommendations after 120). `ai_set_recommendation_status` is the only one callable by signed-in users.

## Semantic memory (migration `012_ai_semantic_memory.sql`)
- Extension `vector` (schema `extensions`).
- `ai_memory_embeddings(memory_id pk -> ai_memory on delete cascade, wedding_id, embedding vector(384), model, content_hash, updated_at)`. A search index only: `ai_memory` stays the source of truth, and the whole table can be dropped and rebuilt. RLS on, no policies, privileges revoked from `anon` and `authenticated`.
- `ai_memories_to_embed(wedding, limit)`: notes with no embedding or whose text changed (`md5(content) <> content_hash`). Service role only.
- `ai_store_embedding(memory, embedding, model, hash)`: takes the wedding id from the note row itself, returns false if the note was deleted or edited in the meantime. Service role only.
- `ai_match_memories(wedding, query, k)`: closest notes (cosine distance) of one wedding, `k` clamped to 1..20. Service role only.

## Not created yet (from the master prompt)
`ai_agent_tools` (allow-lists live in code), `ai_approvals` (decision fields are on the request row), `ai_memory_embeddings` (needs pgvector), `ai_feedback`.
