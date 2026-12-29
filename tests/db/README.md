# Database tests

Runs the real SQL (every migration) on a throwaway local Postgres 16 with pgvector, then checks behaviour and permissions as
four different roles: the database owner, `service_role` (the Edge Functions), `authenticated` (a signed-in couple or the
super admin) and `anon` (a visitor).

```bash
python3 -m pip install pgserver     # bundles Postgres 16 + pgvector; installs nothing system-wide
npm run test:db
```

| File | What it is |
|---|---|
| `bootstrap.sql` | A stand-in for the parts of Supabase the SQL relies on (roles, `auth`, `storage`, default grants). **Never run it on a real project.** |
| `functional.sql` | AI features: who may call what, tenant isolation, the approval engine (approve, reject, expire, twice, lapsed plan), semantic memory, automations, admin reports and controls, per-agent caps. |
| `security.sql` | The rest of the app: what an anonymous visitor can reach, a couple trying to read or change another couple's data or escalate privileges, member management, super admin, storage buckets, guest links. |
| `run.py` | Applies everything twice, checks the combined `ALL_IN_ORDER.sql` against the migrations, runs both test files, exits 1 on any failure. |

What this cannot cover: Supabase itself (Auth, real JWT handling, the Storage service), Edge Functions (Deno), the AI provider,
the embedding model, payments and email. Those need a staging project.

When you add a migration, add checks for it to `functional.sql` or `security.sql` and make sure `supabase/ALL_IN_ORDER.sql`
contains it (the combined-file check fails otherwise).
