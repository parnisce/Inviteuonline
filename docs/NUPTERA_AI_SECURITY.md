# Nuptera · AI security

| Threat | Control | Verified by |
|---|---|---|
| Reading another wedding's data | `ai_authorize` proves owner or partner membership in SQL; tools use only that wedding id; tables have RLS | Unit test: tools ignore a model-supplied `wedding_id`. **RLS not yet tested on a live database** |
| Browser tampering with AI data | writes revoked from `authenticated`; all writes go through the service role | Migration review; live check pending |
| Model tries to change data | write tools only create requests; execution happens in `ai_resolve_action` after a human decision | Unit test: a proposal never touches `tasks` |
| Approving twice, after reject, or after expiry | row lock and status check; unique idempotency key; expiry check | SQL review. **The SQL has not been executed against Postgres yet** |
| Approver lost access or subscription lapsed | membership and `wedding_writable` re-checked at execution time | SQL review |
| Prompt injection through vendor notes, guest messages or memory | fenced as `<untrusted_data>` with closing tags neutralised; system rules say it is data; the model has no tool that sends, pays or publishes | Unit tests for fencing. **Model behaviour under attack not tested** |
| Runaway cost | master switch, per-plan monthly quota, 20 requests per minute, at most 5 steps and 8 tool calls, output caps, usage logging | Unit tests for the limits |
| Secret exposure | key read from Edge Function environment only, sent in a header, never logged or returned | Unit test |
| Wrong numbers | totals computed in code; the model is told to use tool figures only | Unit tests on the arithmetic. Model compliance is not guaranteed |
| Admin snooping | admins see usage, error codes, approval statuses and job states only, through `admin_ai_*` functions that check `is_super_admin()`; **no admin policy exists on conversations, messages or memory**; opening the security report and retrying a job are written to `admin_logs`; agent edits are audited by trigger | Static tests on the migration; live check pending |

## Verification status
The permission rules above (closed functions, tenant isolation, admin limits, approval engine) were exercised on a real Postgres 16
with 272 automated checks (`npm run test:db`, see `docs/NUPTERA_REVIEW.md`), run as the owner, `service_role`, a signed-in user, the
super admin and an anonymous visitor. What is still unverified is Supabase's own Auth and Storage services, the Edge Functions on Deno,
the embedding model and the AI provider's behaviour under prompt-injection attempts.

## Semantic memory
- The search index is unreadable from the browser; only Edge Functions (service role) can query it, and the wedding id is fixed on the server after the membership check.
- `ai_store_embedding` derives the wedding from the note, so a caller cannot file a vector under another wedding, and a stale hash is rejected.
- Note text is fenced as untrusted data wherever the assistant sees it, including in the `search_memories` results.
- Embedding runs inside Supabase's own runtime; no note text goes to an extra provider for indexing.

## Residual risks
- The model can still write inaccurate prose around correct numbers.
- Vendor and guest text is treated as untrusted but is still shown to the model.
- Conversation text is sent to the AI provider. **Update the Privacy Policy before enabling.**
- There is no abuse detection beyond the rate limits.
