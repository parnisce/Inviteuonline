# Nuptera · Feature inventory (Phase A)

Legend: ✅ built · 🟡 partial · ❌ missing. "Built" means the code exists and passed local checks; live behaviour against your Supabase is tested by you.

## Wedding management modules (master prompt §4)

| Module | Status | Notes |
|---|---|---|
| Wedding profile | 🟡 | Names, date, venue, style, estimated guests, total budget ✅. **Ceremony vs reception location, theme/preferences** are free text in the invitation content, not profile fields |
| Checklist | 🟡 | Starter tasks, categories, priorities, due dates, assignment, calendar ✅. **Overdue reminders** ❌ |
| Budget | 🟡 | Total, categories, estimated/actual/paid, vendor link, deadlines, receipts, chart ✅. **Per-category allocated amounts** ❌ |
| Guests | 🟡 | Groups, side, plus-ones, meal, dietary, invitation and RSVP status, CSV ✅. **Family relationships, special seating needs** ❌ |
| Digital invitations | ✅ | 24 templates + custom designer, public URL, RSVP, QR pass, check-in |
| Vendors | 🟡 | Contact, quotation, status, deadline, payments, contract ✅. **Communication history, itemised quotations** ❌ |
| Timeline | 🟡 | Events with start time, location, responsible ✅. **End time / duration, conflict detection** ❌ |
| Seating | ✅ | Tables, capacity, assignment (drag and drop + dropdown), printable |

## Platform

| Area | Status |
|---|---|
| Auth, roles, redirects | ✅ |
| Super Admin (15 sections) | ✅ |
| Subscriptions and entitlements | ✅ (live payment providers untested) |
| Emails and queue | ✅ (never sent live) |
| SEO / AI-readable files | ✅ |
| Branding as Nuptera | ✅ (merged) |

## AI (master prompt §5–§13)

| Item | Status |
|---|---|
| Provider layer | ❌ |
| Nora (first called NIA) + 5 agents | ❌ |
| AI Command Center `/app/ai` | ❌ |
| Approval system | ❌ |
| Persistent memory, pgvector | ✅ built, untested on a live database (migration 012) |
| Tool registry | ❌ |
| Background automations (briefing, alerts, follow-ups, weekly report) | ❌ |
| Admin AI management | ❌ |
| AI usage limits per plan | ❌ |

Status of each AI item is tracked in `NUPTERA_IMPLEMENTATION_PROGRESS.md`.
