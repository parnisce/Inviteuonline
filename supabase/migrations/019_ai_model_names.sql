-- Nuptera · 019 · allow OpenRouter model names.
-- OpenRouter names look like "anthropic/claude-sonnet-5.6" (vendor/model); the old check rejected the "/".
-- Run after 018. Safe to re-run.
alter table public.ai_agents drop constraint if exists ai_agents_model_format;
alter table public.ai_agents add constraint ai_agents_model_format check (model is null or model ~ '^[A-Za-z0-9._:/-]{1,100}$');

-- The seeded default was an Anthropic-direct name. Point it at the OpenRouter equivalent, but only if nobody has changed it.
update public.platform_settings set value = '"anthropic/claude-sonnet-5.6"'::jsonb
where key = 'ai_default_model' and value = '"claude-sonnet-5-6"'::jsonb;
