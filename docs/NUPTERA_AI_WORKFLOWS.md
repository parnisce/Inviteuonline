# Nuptera · AI workflows

## Ask a question
The couple picks an assistant and sends a message. `ai-chat` runs, tools read live data, and the reply comes back. It costs one message of the monthly quota.

## Propose and approve a change
1. The assistant calls `propose_create_task` or `propose_save_memory`. A row is written to `ai_action_requests` (`pending`, expires in 7 days, logged as `proposed`).
2. The couple sees it under "Waiting for your approval": title, description, who suggested it and when it expires.
3. **Approve** calls `ai-approve`, which runs `ai_resolve_action`: it locks the row, re-checks membership and subscription, performs the insert, marks the request `executed` and logs it.
4. **Reject** marks it `rejected`; nothing runs. Past its expiry it becomes `expired`; nothing runs. A second click returns the stored outcome and never repeats the action.

## Wedding memory
Couples add, edit and delete notes in the panel. Assistants may only propose a memory, and it is saved after approval. The 15 newest are included in every conversation as untrusted data.

## Switching it on (operator)
1. Run the migrations.
2. Deploy `ai-chat` and `ai-approve`.
3. Set the secret `OPENROUTER_API_KEY` (or `ANTHROPIC_API_KEY` for Anthropic direct), and set a credit limit on the key at the provider first.
4. Set the platform setting `ai_enabled` to `true`.
5. Check the plan limits in Admin → Plans.

## Automations (Phase H, migration 010)
The existing `cron` Edge Function (every ~5 minutes) now has an `ai_automations` step. It never calls the AI provider and never sends anything outside Nuptera, so it adds no AI cost.

1. **Enqueue** (`ai_enqueue_automations`, only from 06:00 Manila time): for each wedding that is not over, has an active subscription and a plan with `ai_copilot`, and only while `ai_enabled` is true, it queues one `daily_briefing` job, plus a `weekly_report` job on Mondays. A unique key on (wedding, kind, period) makes this idempotent.
2. **Claim** (`ai_claim_jobs`): locks up to 10 due jobs with `skip locked`. A job stuck "running" for more than 10 minutes is retried.
3. **Run** (`runner.ts`): reads that wedding's records, builds recommendations in code (`automations.ts`), stores them, and sends an in-app notification to the owner and partner once per new briefing or weekly report.
4. **Finish** (`ai_finish_job`): success, or retry with back-off (5, 15, 45 minutes), or `failed` after 3 attempts with the error kept.

| Automation | What the couple gets |
|---|---|
| Daily briefing | days to go, checklist progress, overdue and upcoming tasks, budget position, guests who have not replied, vendors awaiting a decision |
| Budget alerts | over budget, 90 percent or more committed, categories above estimate, payments due within 7 days |
| RSVP follow-up | who has not replied, the deadline, and a **message template to copy** (never sent) |
| Vendor follow-up | decisions due within 14 days, booked vendors without a contract, with an inquiry template when no quotation is recorded |
| Schedule alert | events that start at the same time or share the same person |
| Weekly report (Mondays) | progress, outstanding work, budget, guests, vendors, what is coming up and up to three suggested priorities |

Recommendations appear on `/app/ai` under "From your assistants" and can be marked done or dismissed. Each kind repeats at most once per week (the dedupe key includes the ISO week), so the couple is not nagged daily about the same thing.

Not covered: the report cannot say what was completed "this week", because tasks do not store a completion date. The built-in guest reminder feature (`queue_rsvp_reminders`, part of the Pro plan's reminders) still emails guests on its own schedule; that is separate from the AI and was not changed.

## Not built yet
Sending reminders or vendor messages after approval (there is no send action, only templates to copy), and the admin AI pages (Phase I).
