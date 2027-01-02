# Nuptera · AI agents

Role text and tool allow-lists live in `supabase/functions/_shared/ai/agents.ts`, in code, so they cannot be loosened from the database. The `ai_agents` table holds the display text, an enable switch, an optional model override and admin-added extra instructions (appended after the safety rules; they cannot remove them).

| Agent | Title | Tools |
|---|---|---|
| **Nora** (id `nia`) | Wedding Planner | wedding summary, tasks, overdue tasks, budget, budget alerts, guest summary, vendors, timeline, memories. Proposes: task, memory |
| **Penny** (id `budget`) | Financial Planner | wedding summary, budget, expenses, budget alerts, vendors, quotation comparison, memories. Proposes: task, memory |
| **Vera** | Vendor Manager | wedding summary, vendors, quotation comparison, memories. Proposes: task, memory. Writes inquiry text for the couple to copy |
| **Gia** | Guest Manager | wedding summary, guest summary, pending guests (contact details are never returned), memories. Proposes: task, memory. Writes reminder text |
| **Lumi** | Wedding Designer | wedding summary, memories. Proposes: memory. Text suggestions only (no image generation yet) |
| **Eli** | Event Coordinator | wedding summary, tasks, timeline, schedule conflicts, memories. Proposes: task, memory |

- **Routing:** the user chooses the assistant. Nora tells the couple which specialist can go further; it does not call other agents yet.
- **Usage tracking:** every request writes `ai_usage_logs` (agent, model, tokens, status, duration).
- **Defaults:** all six enabled. Default model `claude-sonnet-5-6`, overridable by the platform setting `ai_default_model`, the env var `AI_MODEL` or a per-agent `ai_agents.model`.
