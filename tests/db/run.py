#!/usr/bin/env python3
"""
Database tests for Nuptera. Starts a THROWAWAY local Postgres 16 (with pgvector), builds a small stand-in for the parts of
Supabase the SQL relies on (roles, auth, storage), then:

  1. applies profiles.sql and every migration in order,
  2. applies them all a second time (they must be safe to re-run),
  3. applies the combined supabase/ALL_IN_ORDER.sql to a fresh database and compares it with step 1; also applies
     supabase/UPGRADE_FROM_008.sql on top of a database at migration 008 and compares that,
  4. runs functional.sql (AI features, approvals, memory, automations, admin reports),
  5. runs security.sql (anonymous visitors, cross-couple access, member management, admin, storage).

Needs:  pip install pgserver        (bundles Postgres 16 and pgvector; nothing is installed system-wide)
Run:    python3 tests/db/run.py     (or: npm run test:db)
Nothing here touches Supabase or any real database. Exit code 1 if anything fails.
"""
import glob, os, re, subprocess, sys, tempfile

try:
    import pgserver
except ImportError:
    sys.exit('This test needs the pgserver package:  python3 -m pip install pgserver')

HERE = os.path.dirname(os.path.abspath(__file__))
SQL = os.path.join(HERE, '..', '..', 'supabase')
MIGRATIONS = [os.path.join(SQL, 'profiles.sql')] + sorted(glob.glob(os.path.join(SQL, 'migrations', '*.sql')))
PSQL = os.path.join(os.path.dirname(pgserver.__file__), 'pginstall', 'bin', 'psql')

data_dir = tempfile.mkdtemp(prefix='nuptera-dbtest-')
server = pgserver.get_server(data_dir, cleanup_mode='delete')
failures = []


def psql(args, db='postgres'):
    env = dict(os.environ, PGHOST=data_dir, PGUSER='postgres', PGDATABASE=db)
    return subprocess.run([PSQL, '-q', *args], env=env, capture_output=True, text=True)


def apply(files, db, label):
    bad = 0
    for f in files:
        r = psql(['-v', 'ON_ERROR_STOP=1', '-f', f], db)
        errs = [l for l in (r.stdout + r.stderr).splitlines() if re.search(r'ERROR|FATAL', l)]
        if errs:
            bad += 1
            failures.append(f'{label}: {os.path.basename(f)}: {errs[0][:200]}')
    print(f'{label}: {len(files) - bad}/{len(files)} files applied cleanly')


def scalar(sql, db='postgres'):
    return psql(['-At', '-c', sql], db).stdout.strip()


boot = os.path.join(HERE, 'bootstrap.sql')
psql(['-v', 'ON_ERROR_STOP=1', '-f', boot])
version = scalar("select split_part(version(), ' on ', 1)")
print(f'Postgres: {version}')
apply(MIGRATIONS, 'postgres', '1. apply in order')
apply(MIGRATIONS, 'postgres', '2. apply again (idempotent)')

# 3. the combined file, on a fresh database, must produce the same objects
psql(['-c', 'create database combined'])
psql(['-v', 'ON_ERROR_STOP=1', '-f', boot], 'combined')
apply([os.path.join(SQL, 'ALL_IN_ORDER.sql')], 'combined', '3. combined file on a fresh database')
objects = ("select (select count(*) from pg_tables where schemaname = 'public') || ' tables, ' || "
           "(select count(*) from pg_proc where pronamespace = 'public'::regnamespace) || ' functions, ' || "
           "(select count(*) from pg_policies) || ' policies, ' || (select count(*) from storage.buckets) || ' buckets'")
a, b = scalar(objects), scalar(objects, 'combined')
print(f'   migrations: {a}\n   combined:   {b}')
if a != b:
    failures.append(f'combined ALL_IN_ORDER.sql differs from the migrations ({a} vs {b})')

# 3b. a database that is at migration 008 (where the AI pages are missing) plus the single-paste upgrade file must end up the same
UPGRADE = os.path.join(SQL, 'UPGRADE_FROM_008.sql')
if os.path.exists(UPGRADE):
    psql(['-c', 'create database upgraded'])
    psql(['-v', 'ON_ERROR_STOP=1', '-f', boot], 'upgraded')
    upto008 = [f for f in MIGRATIONS if not os.path.basename(f)[:3].isdigit() or int(os.path.basename(f)[:3]) <= 8]
    apply(upto008, 'upgraded', '3b. profiles + migrations up to 008 on a fresh database')
    apply([UPGRADE], 'upgraded', '3c. the single-paste upgrade file on top of that')
    c = scalar(objects, 'upgraded')
    print(f'   upgraded:   {c}')
    if a != c:
        failures.append(f'UPGRADE_FROM_008.sql does not produce the same database as the migrations ({a} vs {c})')

# 4 and 5. behaviour and permissions
total_pass = 0
# The objects the app's System check page looks for (src/lib/dbSetup.js); security.sql confirms they all exist.
probes = sorted(set(re.findall(r"'((?:table|fn|ext):[a-z0-9_]+)'", open(os.path.join(HERE, '..', '..', 'src', 'lib', 'dbSetup.js')).read())))
probe_literal = '{' + ','.join(probes) + '}'
for name in ('functional.sql', 'security.sql'):
    r = psql(['-v', f'all_probes={probe_literal}', '-f', os.path.join(HERE, name)])
    out = r.stdout + r.stderr
    p, fl = len(re.findall(r'PASS ', out)), re.findall(r'FAIL .*', out)
    errs = [l for l in out.splitlines() if re.search(r'ERROR', l)]
    total_pass += p
    print(f'{name}: {p} passed, {len(fl)} failed, {len(errs)} errors')
    failures += [f'{name}: {x[:200]}' for x in fl] + [f'{name}: {x[:200]}' for x in errs]

server.cleanup()
if failures:
    print('\nFAILURES:')
    for f in failures:
        print(' -', f)
    sys.exit(1)
print(f'\nAll good: {total_pass} database checks passed.')
