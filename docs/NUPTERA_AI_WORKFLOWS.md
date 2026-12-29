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
3. Set the secret `ANTHROPIC_API_KEY`, and set a spending limit at the provider first.
4. Set the platform setting `ai_enabled` to `true`.
5. Check the plan limits in Admin → Plans.

## Not built yet
Daily briefing, budget alerts, RSVP and vendor follow-ups, weekly report (Phase H); sending reminders after approval; admin AI dashboards (Phase I).
