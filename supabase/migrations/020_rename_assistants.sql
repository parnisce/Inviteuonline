-- Nuptera · 020 · friendlier display names for two AI assistants.
-- NIA becomes Nora and Budget becomes Penny. The internal ids ('nia', 'budget') do not change, so saved conversations,
-- settings, caps and usage history keep working. Only rows that still carry the original seeded name are renamed.
-- Run after 019. Safe to re-run.
update public.ai_agents set name = 'Nora'  where id = 'nia'    and name = 'NIA';
update public.ai_agents set name = 'Penny' where id = 'budget' and name = 'Budget';
