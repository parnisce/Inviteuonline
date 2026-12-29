# Nuptera · AI architecture (as built in the `nuptera-ai` branch)

```
Browser  /app/ai  (React, src/app/pages/AiCenter.jsx)
  ├─ reads its own data through RLS: ai_agents, ai_conversations, ai_messages, ai_action_requests, ai_memory, rpc ai_status
  ├─ POST ai-chat      { wedding_id, agent_id, message, conversation_id? }
  └─ POST ai-approve   { action_id, decision }
Supabase Edge Functions (Deno, service role, user identified from the JWT by requireUser)
  ai-chat:    rate_limit → ai_authorize (SQL) → load context → runAgent(provider, tools) → store messages + usage
  ai-approve: rate_limit → ai_resolve_action (SQL, one transaction)
Postgres:  ai_* tables (RLS), ai_authorize(), ai_resolve_action(), ai_status()
Model provider (Anthropic Messages API), server-side key only
```

## Request flow (`ai-chat`)
1. Identify the user from the JWT. Validate the body (UUIDs, agent id, message up to 4000 characters).
2. `rate_limit`: 20 requests per minute per user.
3. `ai_authorize(user, wedding)` in SQL, in this order: platform switch `ai_enabled`, profile active, user is **owner or partner of that wedding**, plan has `ai_copilot` and the subscription is writable, monthly message quota not used up. Any failure returns a reason and nothing else runs.
4. Load the conversation (it must belong to the same user and wedding), the agent row (must be enabled), up to 15 saved memories and the last 30 messages.
5. Build the system prompt: role, non-negotiable safety rules, any admin extras, date and couple, memories wrapped as untrusted data.
6. `runAgent`: model, tool calls, results, repeat (at most 5 steps and 8 tool calls; tool output capped at 12,000 characters). A tool that is not on the agent's allow-list does not exist for it.
7. Store the assistant message, log usage (tokens, estimated cost if prices are configured, duration) and return the reply plus any pending approval requests created this turn.

## Principles
- **Numbers come from code.** Budget totals, remaining funds, RSVP counts, headcount and overdue lists are computed in `_shared/ai/logic.ts` from database rows. The model only narrates them.
- **The model never chooses the wedding.** `weddingId` is fixed in the tool context after `ai_authorize`. A `wedding_id` in tool arguments is ignored (covered by a unit test).
- **Reads are direct, writes are proposals.** The only write tools create an `ai_action_requests` row. Wedding data changes only when a person approves and `ai_resolve_action` runs.
- **No arbitrary SQL and no outbound messages.** There is no tool that sends email, contacts vendors, pays, publishes or edits money fields.
- **Provider independence.** `provider.ts` defines a `Provider` function type. Anthropic is one implementation (retries on 429 and 5xx, 45-second timeout, key only in a header).

## Not built yet
Streaming, NIA delegating to specialists automatically (the user picks the agent), image generation, tools that change budget, vendor or timeline records, sending reminders or messages, and searching past conversations or uploaded documents (only saved memory notes are searched by meaning). Background jobs, the admin AI pages and semantic memory are built; see the roadmap.
