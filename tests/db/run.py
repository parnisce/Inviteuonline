#!/usr/bin/env python3
"""
Database tests for Nuptera. Starts a THROWAWAY local Postgres 16 (with pgvector), builds a small stand-in for the parts of
Supabase the SQL relies on (roles, auth, storage), then:

  1. applies profiles.sql and every migration in order,
  2. applies them all a second time (they must be safe to re-run),
  3. applies the combined supabase/ALL_IN_ORDER.sql to a fresh database and compares it with step 1; also applies
     supabase/UPGRADE_FROM_008.sql on top of a database at migration 008 and compares that,
  4. runs functional.sql (AI features, approvals, memory, automations, admin reports),
  5. runs security.sql (anonymous visitors, cross-couple access, member management, admin, storage),
  6. runs the demo-wedding script (supabase/demo/demo_wedding.sql) on a fresh database: new account, re-run, refusals,
     and an account that already has a workspace; then checks the data and row-level isolation (demo_checks.sql).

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

# 6. the demo-wedding script (supabase/demo/demo_wedding.sql) on a fresh database
DEMO = os.path.join(SQL, 'demo', 'demo_wedding.sql')
if os.path.exists(DEMO):
    psql(['-c', 'create database demotest'])
    psql(['-v', 'ON_ERROR_STOP=1', '-f', boot], 'demotest')
    apply(MIGRATIONS, 'demotest', '6. demo script: migrations on a fresh database')
    seed = open(DEMO).read()
    PLACE = 'YOUR-TEST-ACCOUNT@example.com'
    assert seed.count(PLACE) >= 1 and "v_replace boolean := false;" in seed, 'the demo script lost its EDIT lines'
    psql(['-c', "insert into auth.users (id, email, raw_user_meta_data) values "
                "('00000000-0000-0000-0000-00000000d001', 'demo-a@t.test', '{\"first_name\":\"Demo\",\"last_name\":\"A\"}'), "
                "('00000000-0000-0000-0000-00000000d002', 'demo-b@t.test', '{\"first_name\":\"Demo\",\"last_name\":\"B\"}'), "
                "('00000000-0000-0000-0000-00000000d003', 'demo-c@t.test', '{\"first_name\":\"Demo\",\"last_name\":\"C\"}')"], 'demotest')

    def run_demo(email, replace):
        text = seed.replace(PLACE, email, 1).replace('v_replace boolean := false;', f"v_replace boolean := {'true' if replace else 'false'};", 1)
        path = os.path.join(data_dir, 'demo_run.sql')
        open(path, 'w').write(text)
        r = psql(['-v', 'ON_ERROR_STOP=1', '-f', path], 'demotest')
        return r.returncode == 0, (r.stdout + r.stderr)

    def demo_checks(email, tag, welcome=0):
        global total_pass
        r = psql(['-v', f'email={email}', '-v', 'other=demo-c@t.test', '-v', f'tag={tag}', '-v', f'welcome={welcome}', '-f', os.path.join(HERE, 'demo_checks.sql')], 'demotest')
        out = r.stdout + r.stderr
        p, fl = len(re.findall(r'PASS ', out)), re.findall(r'FAIL .*', out)
        errs = [l for l in out.splitlines() if re.search(r'ERROR', l)]
        total_pass += p
        print(f'demo_checks.sql [{tag}]: {p} passed, {len(fl)} failed, {len(errs)} errors')
        failures.extend([f'demo [{tag}]: {x[:200]}' for x in fl] + [f'demo [{tag}]: {x[:200]}' for x in errs])

    def expect_refused(label, email, replace, needle):
        ok, out = run_demo(email, replace)
        good = (not ok) and needle in out
        total_pass_add = 1 if good else 0
        globals()['total_pass'] += total_pass_add
        print(f'   {label}: {"refused as expected" if good else "WRONG"}')
        if not good: failures.append(f'demo: {label} did not fail with "{needle}": {out[-300:]}')

    # every picture embedded in the script must be well-formed SVG (a stray "&" once broke the hero image)
    import base64, xml.etree.ElementTree as ET
    uris = set(re.findall(r'data:image/svg\+xml;base64,([A-Za-z0-9+/=]+)', seed))
    bad_svg = []
    for u in uris:
        try: ET.fromstring(base64.b64decode(u))
        except Exception as e: bad_svg.append(str(e)[:80])
    print(f'   embedded pictures: {len(uris)} distinct, {len(bad_svg)} not valid SVG')
    if len(uris) < 15 or bad_svg: failures.append(f'demo: embedded pictures are not all valid SVG ({len(uris)} found): {bad_svg[:2]}')
    else: total_pass += 1
    expect_refused('the placeholder email', PLACE, False, 'No account with the email')
    expect_refused('an email with no account', 'nobody@t.test', False, 'No account with the email')
    ok, out = run_demo('demo-a@t.test', False)
    if not ok: failures.append('demo: first run on a fresh account failed: ' + out[-400:])
    demo_checks('demo-a@t.test', 'new account')
    expect_refused('running again without v_replace', 'demo-a@t.test', False, 'already has a wedding')
    ok, out = run_demo('demo-a@t.test', True)
    if not ok: failures.append('demo: re-run with v_replace failed: ' + out[-400:])
    demo_checks('demo-a@t.test', 'run again with v_replace')
    # an account that already has a workspace from onboarding, with its own tasks
    psql(['-c', "select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000d002', false), "
                "public.create_wedding('Pam', 'Dan', current_date + 200, 'Somewhere', 'Classic', 80, 500000, 'basic', 'monthly')"], 'demotest')
    expect_refused('an account with an existing workspace, v_replace off', 'demo-b@t.test', False, 'already has a wedding ("Pam & Dan")')
    if scalar("select count(*) from public.weddings where couple_name = 'Pam & Dan'", 'demotest') != '1':
        failures.append('demo: a refused run changed the existing wedding')
    ok, out = run_demo('demo-b@t.test', True)
    if not ok: failures.append('demo: replacing an existing workspace failed: ' + out[-400:])
    demo_checks('demo-b@t.test', 'existing workspace replaced', welcome=1)
    if scalar("select count(*) from public.weddings where owner_id in ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000d002')", 'demotest') != '2':
        failures.append('demo: should leave exactly one wedding per account')
    slugs = scalar("select string_agg(slug, ',' order by slug) from public.weddings", 'demotest')
    print(f'   slugs after three runs: {slugs}')
    if len(set(slugs.split(','))) != 2: failures.append('demo: the two demo weddings should have different addresses')

server.cleanup()
if failures:
    print('\nFAILURES:')
    for f in failures:
        print(' -', f)
    sys.exit(1)
print(f'\nAll good: {total_pass} database checks passed.')
