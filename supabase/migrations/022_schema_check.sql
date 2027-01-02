-- Nuptera · 022 · lets the Super Admin page "System check" see which database updates have been applied.
-- The app keeps a list of objects each migration creates; this function only answers "which of these exist?".
-- It reads the catalog by name and changes nothing. Safe to re-run.

create or replace function public.admin_schema_check(p_probes text[])
returns text[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_out text[] := '{}';
  p text; v_kind text; v_name text;
begin
  if not public.is_super_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(array_length(p_probes, 1), 0) > 200 then raise exception 'too many probes' using errcode = '22023'; end if;
  foreach p in array coalesce(p_probes, '{}') loop
    v_kind := split_part(p, ':', 1);
    v_name := split_part(p, ':', 2);
    if v_name !~ '^[a-z_][a-z0-9_]*$' then continue; end if;
    if v_kind = 'table' and to_regclass('public.' || v_name) is not null then
      v_out := v_out || p;
    elsif v_kind = 'fn' and exists (
      select 1 from pg_catalog.pg_proc x join pg_catalog.pg_namespace n on n.oid = x.pronamespace
      where n.nspname = 'public' and x.proname = v_name) then
      v_out := v_out || p;
    elsif v_kind = 'ext' and exists (select 1 from pg_catalog.pg_extension e where e.extname = v_name) then
      v_out := v_out || p;
    end if;
  end loop;
  return v_out;
end $$;

revoke all on function public.admin_schema_check(text[]) from public, anon;
grant execute on function public.admin_schema_check(text[]) to authenticated;
