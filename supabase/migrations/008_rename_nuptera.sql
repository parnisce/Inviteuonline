-- Nuptera · 008 · the product was renamed from EverAfter to Nuptera.
-- Updates the stored site name and clears the placeholder support address, only if you have not changed them. Safe to re-run.
update public.platform_settings set value = '"Nuptera"', updated_at = now()
  where key = 'site_name' and value = '"EverAfter"'::jsonb;
update public.platform_settings set value = '""'::jsonb, updated_at = now()
  where key = 'support_email' and value = '"hello@everafter.app"'::jsonb;
