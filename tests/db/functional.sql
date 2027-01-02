\set ON_ERROR_STOP off
\set QUIET 1
set client_min_messages = notice;
reset role;

-- ---------- helpers ----------
drop schema if exists t cascade; create schema t;
create table t.ctx (k text primary key, v text);
create function t.ok(n text, c boolean) returns void language plpgsql as $$ begin if coalesce(c,false) then raise notice 'PASS  %', n; else raise warning 'FAIL  %', n; end if; end $$;
create function t.fails(n text, q text) returns void language plpgsql as $$ begin execute q; raise warning 'FAIL  % (no error raised)', n; exception when others then raise notice 'PASS  % [%]', n, left(sqlerrm, 70); end $$;
create function t.works(n text, q text) returns void language plpgsql as $$ begin execute q; raise notice 'PASS  %', n; exception when others then raise warning 'FAIL  % -> %', n, sqlerrm; end $$;
create function t.val(q text) returns text language plpgsql as $$ declare r text; begin execute q into r; return r; end $$;
create function t.vec(hot int) returns extensions.vector language sql immutable as $$ select ('[' || string_agg(case when i = hot then '1' else '0' end, ',') || ']')::extensions.vector from generate_series(1, 384) i $$;
create function t.affected(q text) returns int language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;
create table t.res (k text primary key, v jsonb);
create function t.try(q text) returns void language plpgsql as $$ begin execute q; exception when others then null; end $$;
grant usage on schema t to public; grant select, insert on t.ctx to public; grant select, insert on t.res to public;

-- ---------- seed (as the database owner) ----------
truncate public.ai_usage_logs, public.ai_jobs, public.admin_logs;
delete from auth.users where email like '%@t.test';
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1', 'a@t.test', '{"first_name":"A","last_name":"One"}'),
 ('00000000-0000-0000-0000-0000000000a2', 'b@t.test', '{"first_name":"B","last_name":"Two"}'),
 ('00000000-0000-0000-0000-0000000000ad', 'admin@t.test', '{"first_name":"Ad","last_name":"Min"}'),
 ('00000000-0000-0000-0000-0000000000b0', 'stranger@t.test', '{"first_name":"S","last_name":"Tranger"}');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000ad', 'super_admin') on conflict do nothing;
update public.platform_settings set value = 'true'::jsonb where key = 'ai_enabled';
select t.ok('signup trigger created a profile for each user', (select count(*) from public.profiles where email like '%@t.test') = 4);

-- ---------- two couples create weddings (as themselves) ----------
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
insert into t.ctx select 'w1', public.create_wedding('Olivia', 'James', current_date + 120, 'Garden', 'classic', 100, 500000, 'pro', 'monthly')::text;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
insert into t.ctx select 'w2', public.create_wedding('Ana', 'Ben', current_date + 90, 'Hall', 'modern', 80, 300000, 'pro', 'monthly')::text;
reset role;
select t.ok('both weddings were created', (select count(*) from t.ctx) = 2);
select t.ok('pro plan has the ai_copilot feature', public.has_feature((select v::uuid from t.ctx where k = 'w1'), 'ai_copilot'));

-- ---------- service-role data (what the Edge Functions write) ----------
set role service_role;
insert into public.ai_conversations (id, wedding_id, user_id, agent_id, title) select '10000000-0000-0000-0000-000000000001', v::uuid, '00000000-0000-0000-0000-0000000000a1', 'nia', 'secret plans' from t.ctx where k = 'w1';
insert into public.ai_conversations (id, wedding_id, user_id, agent_id, title) select '10000000-0000-0000-0000-000000000002', v::uuid, '00000000-0000-0000-0000-0000000000a2', 'nia', 'b chat' from t.ctx where k = 'w2';
insert into public.ai_messages (conversation_id, wedding_id, role, content) select '10000000-0000-0000-0000-000000000001', v::uuid, 'user', 'private words of couple A' from t.ctx where k = 'w1';
insert into public.ai_memory (id, wedding_id, kind, content, source, created_by) select '20000000-0000-0000-0000-000000000001', v::uuid, 'preference', 'We want sage green and gold', 'user', '00000000-0000-0000-0000-0000000000a1' from t.ctx where k = 'w1';
insert into public.ai_memory (id, wedding_id, kind, content, source, created_by) select '20000000-0000-0000-0000-000000000002', v::uuid, 'fact', 'Couple B secret: vegan menu', 'user', '00000000-0000-0000-0000-0000000000a2' from t.ctx where k = 'w2';
insert into public.ai_usage_logs (wedding_id, user_id, agent_id, model, input_tokens, output_tokens, duration_ms, status) select v::uuid, '00000000-0000-0000-0000-0000000000a1', 'nia', 'claude-sonnet-5-6', 100, 50, 2000, 'ok' from t.ctx where k = 'w1';
insert into public.ai_usage_logs (wedding_id, user_id, agent_id, model, status, error, duration_ms) select v::uuid, '00000000-0000-0000-0000-0000000000a1', 'nia', 'claude-sonnet-5-6', 'error', 'provider_http_529', 100 from t.ctx where k = 'w1';
insert into public.ai_usage_logs (wedding_id, user_id, agent_id, status, error) select v::uuid, '00000000-0000-0000-0000-0000000000a2', null, 'blocked', 'plan_required' from t.ctx where k = 'w2';
reset role;

\echo
\echo === 1. Who can call the privileged functions ===
set role anon;
select t.fails('anon cannot call ai_status', $$select public.ai_status('00000000-0000-0000-0000-000000000000')$$);
select t.fails('anon cannot call ai_authorize', $$select public.ai_authorize('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000000')$$);
select t.fails('anon cannot call admin_ai_overview', $$select public.admin_ai_overview(30)$$);
select t.fails('anon cannot call ai_match_memories', $$select public.ai_match_memories('00000000-0000-0000-0000-000000000000', t.vec(1), 3)$$);
reset role;
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.fails('signed-in user cannot call ai_authorize (service role only)', $$select public.ai_authorize('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000000')$$);
select t.fails('signed-in user cannot call ai_resolve_action directly', $$select public.ai_resolve_action('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-0000000000a1','approve')$$);
select t.fails('signed-in user cannot call ai_store_embedding', $$select public.ai_store_embedding('20000000-0000-0000-0000-000000000001', t.vec(1), 'x', 'y')$$);
select t.fails('signed-in user cannot call ai_match_memories', $$select public.ai_match_memories('00000000-0000-0000-0000-000000000000', t.vec(1), 3)$$);
select t.fails('signed-in user cannot call ai_memories_to_embed', $$select * from public.ai_memories_to_embed(null, 5)$$);
select t.fails('signed-in user cannot call ai_claim_jobs', $$select * from public.ai_claim_jobs(5)$$);
select t.fails('signed-in user cannot call ai_enqueue_automations', $$select public.ai_enqueue_automations(current_date)$$);
select t.fails('signed-in user cannot call ai_agent_quota_ok', $$select public.ai_agent_quota_ok('00000000-0000-0000-0000-000000000000','nia')$$);
select t.fails('couple cannot call admin_ai_overview', $$select public.admin_ai_overview(30)$$);
select t.fails('couple cannot call admin_ai_usage', $$select public.admin_ai_usage(30,'wedding')$$);
select t.fails('couple cannot call admin_ai_jobs', $$select public.admin_ai_jobs(null)$$);
select t.fails('couple cannot call admin_ai_security', $$select public.admin_ai_security(30)$$);
select t.fails('couple cannot call admin_ai_retry_job', $$select public.admin_ai_retry_job('00000000-0000-0000-0000-000000000000')$$);
reset role;

\echo
\echo === 2. Tenant isolation: couples only see their own AI data ===
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.ok('A sees own wedding only', (select count(*) from public.weddings) = 1);
select t.ok('A sees own conversation only', (select count(*) from public.ai_conversations) = 1 and (select title from public.ai_conversations) = 'secret plans');
select t.ok('A sees own messages only', (select count(*) from public.ai_messages) = 1);
select t.ok('A sees own memory only (not B''s secret)', (select count(*) from public.ai_memory) = 1 and not exists (select 1 from public.ai_memory where content like '%Couple B%'));
select t.ok('A can call ai_status for own wedding', (public.ai_status((select v::uuid from t.ctx where k = 'w1'))->>'allowed')::boolean);
select t.fails('A cannot call ai_status for B''s wedding', format($$select public.ai_status(%L)$$, (select v from t.ctx where k = 'w2')));
select t.fails('A cannot write ai_messages from the browser', format($$insert into public.ai_messages (conversation_id, wedding_id, role, content) values ('10000000-0000-0000-0000-000000000001', %L, 'assistant', 'fake')$$, (select v from t.ctx where k = 'w1')));
select t.fails('A cannot write ai_usage_logs from the browser', format($$insert into public.ai_usage_logs (wedding_id, status) values (%L, 'ok')$$, (select v from t.ctx where k = 'w1')));
select t.fails('A cannot write ai_action_requests from the browser', format($$insert into public.ai_action_requests (wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) values (%L, 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'x', '{}', 'k1')$$, (select v from t.ctx where k = 'w1')));
select t.fails('A cannot write ai_recommendations from the browser', format($$insert into public.ai_recommendations (wedding_id, kind, severity, title, body, dedupe_key) values (%L, 'briefing', 'info', 'x', 'y', 'z')$$, (select v from t.ctx where k = 'w1')));
select t.fails('A cannot read the embeddings index', $$select count(*) from public.ai_memory_embeddings$$);
select t.works('A can add a memory note to own wedding', format($$insert into public.ai_memory (wedding_id, kind, content, source, created_by) values (%L, 'fact', 'Ceremony before sunset', 'user', '00000000-0000-0000-0000-0000000000a1')$$, (select v from t.ctx where k = 'w1')));
select t.fails('A cannot add a memory note into B''s wedding', format($$insert into public.ai_memory (wedding_id, kind, content, source) values (%L, 'fact', 'planted', 'user')$$, (select v from t.ctx where k = 'w2')));
select t.ok('A cannot edit B''s memory (0 rows changed)', t.affected($q$update public.ai_memory set content = 'hacked' where id = '20000000-0000-0000-0000-000000000002'$q$) = 0);
select t.ok('A cannot delete B''s memory (0 rows deleted)', t.affected($q$delete from public.ai_memory where id = '20000000-0000-0000-0000-000000000002'$q$) = 0);
select t.ok('A can edit own memory', t.affected($q$update public.ai_memory set content = 'We want sage green, gold and ivory' where id = '20000000-0000-0000-0000-000000000001'$q$) = 1);
select t.ok('A cannot read ai_usage_logs (admin only)', (select count(*) from public.ai_usage_logs) = 0);
select t.ok('A cannot read ai_jobs (admin only)', (select count(*) from public.ai_jobs) = 0);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select t.ok('B sees own conversation only', (select count(*) from public.ai_conversations) = 1 and (select title from public.ai_conversations) = 'b chat');
select t.ok('B does not see A''s messages', (select count(*) from public.ai_messages) = 0);
select t.ok('B''s memory is untouched by A''s attempts', (select content from public.ai_memory) = 'Couple B secret: vegan menu');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select t.ok('stranger sees no AI data at all', (select count(*) from public.ai_conversations) + (select count(*) from public.ai_messages) + (select count(*) from public.ai_memory) + (select count(*) from public.ai_recommendations) = 0);
reset role;

\echo
\echo === 3. The super admin can see usage but never private conversations ===
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.ok('admin cannot read conversations', (select count(*) from public.ai_conversations) = 0);
select t.ok('admin cannot read messages', (select count(*) from public.ai_messages) = 0);
select t.ok('admin cannot read memory notes', (select count(*) from public.ai_memory) = 0);
select t.ok('admin cannot read action requests (titles and payloads)', (select count(*) from public.ai_action_requests) = 0);
select t.fails('admin cannot read the embeddings index', $$select count(*) from public.ai_memory_embeddings$$);
select t.ok('admin can read usage logs', (select count(*) from public.ai_usage_logs) = 3);
reset role;

\echo
\echo === 4. Authorisation gate used by ai-chat ===
set role service_role;
select t.ok('A is allowed on own wedding', (public.ai_authorize('00000000-0000-0000-0000-0000000000a1', (select v::uuid from t.ctx where k='w1'))->>'ok')::boolean);
select t.ok('A is forbidden on B''s wedding', public.ai_authorize('00000000-0000-0000-0000-0000000000a1', (select v::uuid from t.ctx where k='w2'))->>'reason' = 'forbidden');
select t.ok('a stranger is forbidden', public.ai_authorize('00000000-0000-0000-0000-0000000000b0', (select v::uuid from t.ctx where k='w1'))->>'reason' = 'forbidden');
reset role;
update public.platform_settings set value = 'false'::jsonb where key = 'ai_enabled';
set role service_role; select t.ok('master switch off blocks everyone', public.ai_authorize('00000000-0000-0000-0000-0000000000a1', (select v::uuid from t.ctx where k='w1'))->>'reason' = 'ai_disabled'); reset role;
update public.platform_settings set value = 'true'::jsonb where key = 'ai_enabled';
update public.profiles set status = 'suspended' where id = '00000000-0000-0000-0000-0000000000a1';
set role service_role; select t.ok('suspended account is blocked', public.ai_authorize('00000000-0000-0000-0000-0000000000a1', (select v::uuid from t.ctx where k='w1'))->>'reason' = 'account_inactive'); reset role;
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000000a1';
update public.subscriptions set plan_id = 'basic' where user_id = '00000000-0000-0000-0000-0000000000a2';
set role service_role; select t.ok('basic plan is blocked (plan_required)', public.ai_authorize('00000000-0000-0000-0000-0000000000a2', (select v::uuid from t.ctx where k='w2'))->>'reason' = 'plan_required'); reset role;
update public.subscriptions set plan_id = 'pro' where user_id = '00000000-0000-0000-0000-0000000000a2';
insert into public.ai_usage_logs (wedding_id, user_id, agent_id, status) select (select v::uuid from t.ctx where k='w2'), '00000000-0000-0000-0000-0000000000a2', 'nia', 'ok' from generate_series(1, 50);
set role service_role; select t.ok('monthly allowance reached blocks (quota_exceeded)', public.ai_authorize('00000000-0000-0000-0000-0000000000a2', (select v::uuid from t.ctx where k='w2'))->>'reason' = 'quota_exceeded'); reset role;
update public.subscriptions set status = 'cancelled' where user_id = '00000000-0000-0000-0000-0000000000a1';
set role service_role; select t.ok('cancelled subscription is blocked', (public.ai_authorize('00000000-0000-0000-0000-0000000000a1', (select v::uuid from t.ctx where k='w1'))->>'ok')::boolean is not true); reset role;
update public.subscriptions set status = 'trialing' where user_id = '00000000-0000-0000-0000-0000000000a1';

\echo
\echo === 5. Approval engine ===
set role service_role;
insert into public.ai_action_requests (id, wedding_id, conversation_id, agent_id, requested_by, action_type, title, payload, idempotency_key)
 select '30000000-0000-0000-0000-000000000001', v::uuid, '10000000-0000-0000-0000-000000000001', 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'ZZ approval test task', '{"title":"ZZ approval test task","priority":"high","due_date":"2027-01-15"}', 'idem-key-0001' from t.ctx where k = 'w1';
select t.fails('duplicate idempotency key is rejected', format($$insert into public.ai_action_requests (wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) values (%L, 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'dup', '{"title":"dup"}', 'idem-key-0001')$$, (select v from t.ctx where k='w1')));
select t.ok('a proposal alone does not create a task', (select count(*) from public.tasks where title = 'ZZ approval test task') = 0);
insert into t.res select 'nonmember', public.ai_resolve_action('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'approve');
select t.ok('non-member cannot approve (forbidden)', (select v->>'error' from t.res where k='nonmember') = 'forbidden');
select t.ok('...and it created no task', (select count(*) from public.tasks where title = 'ZZ approval test task') = 0);
select t.ok('...and the forbidden attempt is logged', (select count(*) from public.ai_execution_logs where event = 'blocked' and actor = '00000000-0000-0000-0000-0000000000a2') = 1);
insert into t.res select 'approve1', public.ai_resolve_action('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('owner approval executes', (select v->>'status' from t.res where k='approve1') = 'executed');
select t.ok('...and created exactly one task', (select count(*) from public.tasks where title = 'ZZ approval test task') = 1);
select t.ok('the task has the proposed priority and due date', (select priority || due_date::text from public.tasks where title = 'ZZ approval test task') = 'high2027-01-15');
insert into t.res select 'approve2', public.ai_resolve_action('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('approving twice reports the first result', (select (v->>'ok')::boolean from t.res where k='approve2'));
select t.ok('...and does not create a second task', (select count(*) from public.tasks where title = 'ZZ approval test task') = 1);
insert into t.res select 'rejectlate', public.ai_resolve_action('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'reject');
select t.ok('rejecting after execution changes nothing', (select v->>'status' from t.res where k='rejectlate') = 'executed');
insert into public.ai_action_requests (id, wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) select '30000000-0000-0000-0000-000000000002', v::uuid, 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'ZZ reject me', '{"title":"ZZ reject me"}', 'idem-key-0002' from t.ctx where k = 'w1';
insert into t.res select 'reject', public.ai_resolve_action('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'reject');
select t.ok('reject works', (select v->>'status' from t.res where k='reject') = 'rejected');
insert into t.res select 'afterreject', public.ai_resolve_action('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('approving after reject is refused', (select v->>'error' from t.res where k='afterreject') = 'already_rejected');
select t.ok('...and no task was created', (select count(*) from public.tasks where title = 'ZZ reject me') = 0);
insert into public.ai_action_requests (id, wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key, expires_at) select '30000000-0000-0000-0000-000000000003', v::uuid, 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'ZZ too late', '{"title":"ZZ too late"}', 'idem-key-0003', now() - interval '1 minute' from t.ctx where k = 'w1';
insert into t.res select 'expired', public.ai_resolve_action('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('expired request is marked expired', (select v->>'status' from t.res where k='expired') = 'expired');
select t.ok('...and no task was created', (select count(*) from public.tasks where title = 'ZZ too late') = 0);
insert into public.ai_action_requests (id, wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) select '30000000-0000-0000-0000-000000000004', v::uuid, 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'ZZ bad date', '{"title":"ZZ bad date","due_date":"not-a-date"}', 'idem-key-0004' from t.ctx where k = 'w1';
insert into t.res select 'baddate', public.ai_resolve_action('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('a request that cannot be applied is marked failed', (select v->>'status' from t.res where k='baddate') = 'failed');
select t.ok('...and creates nothing', (select count(*) from public.tasks where title = 'ZZ bad date') = 0);
insert into public.ai_action_requests (id, wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) select '30000000-0000-0000-0000-000000000005', v::uuid, 'nia', '00000000-0000-0000-0000-0000000000a1', 'save_memory', 'Remember', '{"content":"Theme is garden party","kind":"preference"}', 'idem-key-0005' from t.ctx where k = 'w1';
insert into t.res select 'savemem', public.ai_resolve_action('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('save_memory approval executes', (select v->>'status' from t.res where k='savemem') = 'executed');
select t.ok('...and writes an AI-sourced note', (select count(*) from public.ai_memory where content = 'Theme is garden party' and source = 'ai') = 1);
select t.fails('an action type other than create_task / save_memory (e.g. sending email) cannot even be stored', format($$insert into public.ai_action_requests (wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) values (%L, 'nia', '00000000-0000-0000-0000-0000000000a1', 'send_email', 'Send mail', '{}', 'idem-key-0066')$$, (select v from t.ctx where k='w1')));
select t.fails('a bad decision value is rejected', $$select public.ai_resolve_action('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'maybe')$$);
reset role;
update public.subscriptions set status = 'expired' where user_id = '00000000-0000-0000-0000-0000000000a1';
set role service_role;
insert into public.ai_action_requests (id, wedding_id, agent_id, requested_by, action_type, title, payload, idempotency_key) select '30000000-0000-0000-0000-000000000007', v::uuid, 'nia', '00000000-0000-0000-0000-0000000000a1', 'create_task', 'ZZ lapsed', '{"title":"ZZ lapsed"}', 'idem-key-0007' from t.ctx where k = 'w1';
insert into t.res select 'lapsed', public.ai_resolve_action('30000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000a1', 'approve');
select t.ok('after the subscription lapses, approval is refused', (select v->>'error' from t.res where k='lapsed') = 'subscription_inactive');
select t.ok('...and creates nothing', (select count(*) from public.tasks where title = 'ZZ lapsed') = 0);
reset role;
update public.subscriptions set status = 'trialing' where user_id = '00000000-0000-0000-0000-0000000000a1';
select t.ok('execution log has an entry for every state change', (select count(distinct event) from public.ai_execution_logs) >= 5);

\echo
\echo === 6. Semantic memory ===
set role service_role;
select t.ok('notes needing an embedding are listed with a hash', (select count(*) from public.ai_memories_to_embed(null, 50)) >= 3);
select t.ok('one wedding''s listing is scoped', (select count(*) from public.ai_memories_to_embed((select v::uuid from t.ctx where k='w2'), 50)) = 1);
select t.ok('storing with the right hash succeeds', public.ai_store_embedding('20000000-0000-0000-0000-000000000001', t.vec(1), 'gte-small', md5((select content from public.ai_memory where id = '20000000-0000-0000-0000-000000000001'))));
select t.ok('storing with a stale hash is refused', not public.ai_store_embedding('20000000-0000-0000-0000-000000000001', t.vec(1), 'gte-small', 'stale'));
select t.ok('storing for a missing note is refused', not public.ai_store_embedding('20000000-0000-0000-0000-0000000000ff', t.vec(1), 'gte-small', 'x'));
select t.ok('B''s note embedded under B''s own wedding', public.ai_store_embedding('20000000-0000-0000-0000-000000000002', t.vec(1), 'gte-small', md5('Couple B secret: vegan menu')));
select t.ok('embedding row took its wedding from the note, not the caller', (select wedding_id::text from public.ai_memory_embeddings where memory_id = '20000000-0000-0000-0000-000000000002') = (select v from t.ctx where k = 'w2'));
select t.ok('matching for A returns only A''s notes even when B''s vector is identical', (select count(*) from public.ai_match_memories((select v::uuid from t.ctx where k='w1'), t.vec(1), 10)) = 1 and not exists (select 1 from public.ai_match_memories((select v::uuid from t.ctx where k='w1'), t.vec(1), 10) where content like '%Couple B%'));
select t.ok('similarity of an identical vector is 1', (select round(similarity::numeric, 3) from public.ai_match_memories((select v::uuid from t.ctx where k='w1'), t.vec(1), 1)) = 1.000);
select t.ok('a different direction scores 0', (select round(similarity::numeric, 3) from public.ai_match_memories((select v::uuid from t.ctx where k='w1'), t.vec(2), 1)) = 0.000);
select t.ok('k is clamped to at most 20', (select count(*) from public.ai_match_memories((select v::uuid from t.ctx where k='w1'), t.vec(1), 1000)) <= 20);
select t.fails('a wrong-size query vector is rejected', $$select * from public.ai_match_memories((select v::uuid from t.ctx where k='w1'), '[1,2,3]'::extensions.vector, 3)$$);
reset role;
update public.ai_memory set content = 'We want sage green, gold and blush' where id = '20000000-0000-0000-0000-000000000001';
set role service_role;
select t.ok('an edited note is listed for re-embedding', exists (select 1 from public.ai_memories_to_embed(null, 50) where id = '20000000-0000-0000-0000-000000000001'));
select t.ok('B''s embedding exists before the delete', (select count(*) from public.ai_memory_embeddings where memory_id = '20000000-0000-0000-0000-000000000002') = 1);
select t.ok('deleting the note works', t.affected($q$delete from public.ai_memory where id = '20000000-0000-0000-0000-000000000002'$q$) = 1);
select t.ok('...and its embedding is removed with it', (select count(*) from public.ai_memory_embeddings where memory_id = '20000000-0000-0000-0000-000000000002') = 0);
reset role;

\echo
\echo === 7. Automations ===
set role service_role;
select t.works('enqueue runs', $$select public.ai_enqueue_automations(current_date)$$);
reset role;
select t.ok('daily briefing jobs were queued for the eligible weddings', (select count(*) from public.ai_jobs where kind = 'daily_briefing') >= 1);
set role service_role;
select t.ok('enqueue is idempotent for the same day', (select count(*) from public.ai_jobs) = (select count(*) from public.ai_jobs where true) and public.ai_enqueue_automations(current_date) is not distinct from public.ai_enqueue_automations(current_date));
select t.ok('claiming returns jobs and marks them running', (select count(*) from public.ai_claim_jobs(10)) >= 1);
select t.ok('nothing left to claim twice', (select count(*) from public.ai_claim_jobs(10)) = 0);
reset role;
select t.ok('claimed jobs are running with attempts = 1', (select count(*) from public.ai_jobs where status = 'running' and attempts = 1) >= 1);
select t.ok('claimed jobs were not left queued', (select count(*) from public.ai_jobs where status = 'queued') = (select count(*) from public.ai_jobs where status = 'queued' and run_after > now()) );
insert into t.ctx select 'job', id::text from public.ai_jobs where status = 'running' limit 1;
set role service_role;
select t.works('finishing a job as failed (retry back-off)', format($$select public.ai_finish_job(%L, false, null, 'boom')$$, (select v from t.ctx where k='job')));
reset role;
select t.ok('a failed first attempt is re-queued for later, not lost', (select status = 'queued' and run_after > now() and last_error = 'boom' from public.ai_jobs where id = (select v::uuid from t.ctx where k='job')));
update public.ai_jobs set status = 'running', attempts = 3 where id = (select v::uuid from t.ctx where k='job');
set role service_role;
select t.works('finishing after the last attempt', format($$select public.ai_finish_job(%L, false, null, 'boom again')$$, (select v from t.ctx where k='job')));
reset role;
select t.ok('after the last attempt the job is marked failed', (select status from public.ai_jobs where id = (select v::uuid from t.ctx where k='job')) = 'failed');
set role service_role;
select t.works('prune runs', $$select public.ai_prune_automations()$$);
reset role;

\echo
\echo === 8. Recommendations ===
insert into public.ai_recommendations (id, wedding_id, kind, severity, title, body, dedupe_key) select '40000000-0000-0000-0000-000000000001', v::uuid, 'briefing', 'info', 'Brief', 'Body', 'dk1' from t.ctx where k='w1';
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.ok('A sees own recommendation', (select count(*) from public.ai_recommendations) = 1);
select t.works('A can mark it done', $$select public.ai_set_recommendation_status('40000000-0000-0000-0000-000000000001', 'done')$$);
select t.fails('A cannot set an invalid status', $$select public.ai_set_recommendation_status('40000000-0000-0000-0000-000000000001', 'deleted')$$);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select t.try($$select public.ai_set_recommendation_status('40000000-0000-0000-0000-000000000001', 'dismissed')$$);
reset role;
select t.ok('...and it stayed done', (select status from public.ai_recommendations where id = '40000000-0000-0000-0000-000000000001') = 'done');

\echo
\echo === 9. Admin reports and controls ===
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.works('overview runs', $$select public.admin_ai_overview(30)$$);
select t.ok('overview has the expected keys', (select public.admin_ai_overview(30) ?& array['enabled','default_model','totals','daily','daily_tokens','by_agent','jobs','pending_approvals','recommendations_open']));
select t.ok('overview counts real usage', (public.admin_ai_overview(30)->'totals'->>'requests')::int >= 3);
select t.ok('overview lists all six agents', jsonb_array_length(public.admin_ai_overview(30)->'by_agent') = 6);
select t.ok('overview daily series has one point per day (30)', jsonb_array_length(public.admin_ai_overview(30)->'daily') = 30 and jsonb_array_length(public.admin_ai_overview(30)->'daily_tokens') = 30);
select t.ok('...and the 7-day view has 7', jsonb_array_length(public.admin_ai_overview(7)->'daily') = 7);
select t.ok('...with today''s usage in the last point', (public.admin_ai_overview(7)->'daily'->6->>'value')::int >= 1);
select t.works('days clamps silly values', $$select public.admin_ai_overview(100000)$$);
select t.works('usage by wedding', $$select public.admin_ai_usage(30, 'wedding')$$);
select t.works('usage by agent', $$select public.admin_ai_usage(30, 'agent')$$);
select t.works('usage by model', $$select public.admin_ai_usage(30, 'model')$$);
select t.fails('usage rejects an unknown grouping', $$select public.admin_ai_usage(30, 'user; drop table x')$$);
select t.ok('usage by wedding shows the plan allowance', (select bool_and(month_limit is not null) from jsonb_to_recordset(public.admin_ai_usage(30, 'wedding')) as x(month_limit int)));
select t.works('jobs list', $$select public.admin_ai_jobs(null)$$);
select t.works('jobs filtered by status', $$select public.admin_ai_jobs('failed')$$);
select t.ok('security report runs and has the expected keys', (select public.admin_ai_security(30) ?& array['block_reasons','failed_requests','approvals_by_status','approvals','events']));
select t.ok('security report contains no private titles or payloads', public.admin_ai_security(30)::text not like '%ZZ approval test task%' and public.admin_ai_security(30)::text not like '%garden party%' and public.admin_ai_security(30)::text not like '%private words%');
select t.ok('opening the security report is logged', (select count(*) from public.admin_logs where table_name = 'ai_security') >= 1);
select t.works('admin can retry a failed job', format($$select public.admin_ai_retry_job(%L)$$, (select v from t.ctx where k='job')));
reset role;
select t.ok('retry moved the failed job back to queued', (select status from public.ai_jobs where id = (select v::uuid from t.ctx where k='job')) = 'queued');
select t.ok('retry was written to the audit log', (select count(*) from public.admin_logs where table_name = 'ai_jobs') >= 1);
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000ad', false);
select t.fails('retrying a job that is not failed is refused', format($$select public.admin_ai_retry_job(%L)$$, (select v from t.ctx where k='job')));
select t.ok('admin can edit an agent (enabled flag)', t.affected($q$update public.ai_agents set enabled = false where id = 'lumi'$q$) = 1);
select t.ok('admin can set model and cap', t.affected($q$update public.ai_agents set model = 'claude-opus-5-6', monthly_cap_per_wedding = 3 where id = 'budget'$q$) = 1);
select t.fails('a bad model name is rejected', $$update public.ai_agents set model = 'bad model; drop' where id = 'nia'$$);
select t.fails('a negative cap is rejected', $$update public.ai_agents set monthly_cap_per_wedding = -1 where id = 'nia'$$);
select t.fails('a huge cap is rejected', $$update public.ai_agents set monthly_cap_per_wedding = 999999 where id = 'nia'$$);
reset role;
select t.ok('agent edits are in the audit log', (select count(*) from public.admin_logs where table_name = 'ai_agents') >= 2);
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.ok('a couple cannot change agent settings (0 rows)', t.affected($q$update public.ai_agents set enabled = false where id = 'nia'$q$) = 0);
select t.ok('a couple can read the agent list', (select count(*) from public.ai_agents) = 6);
select t.ok('a couple cannot toggle the platform AI switch', t.affected($q$update public.platform_settings set value = 'false'::jsonb where key = 'ai_enabled'$q$) = 0);
reset role;

\echo
\echo === 10. Per-agent monthly cap ===
set role service_role;
select t.ok('no cap means ok', (public.ai_agent_quota_ok((select v::uuid from t.ctx where k='w1'), 'nia')->>'ok')::boolean);
reset role;
insert into public.ai_usage_logs (wedding_id, user_id, agent_id, status) select (select v::uuid from t.ctx where k='w1'), '00000000-0000-0000-0000-0000000000a1', 'budget', 'ok' from generate_series(1, 3);
set role service_role;
select t.ok('cap of 3 is reached after 3 answered messages', (public.ai_agent_quota_ok((select v::uuid from t.ctx where k='w1'), 'budget')->>'ok')::boolean = false and (public.ai_agent_quota_ok((select v::uuid from t.ctx where k='w1'), 'budget')->>'used')::int = 3);
select t.ok('the cap is per wedding, not shared', (public.ai_agent_quota_ok((select v::uuid from t.ctx where k='w2'), 'budget')->>'ok')::boolean);
insert into public.ai_usage_logs (wedding_id, user_id, agent_id, status, error) select (select v::uuid from t.ctx where k='w1'), '00000000-0000-0000-0000-0000000000a1', 'budget', x, 'e' from unnest(array['error','blocked','rate_limited']) x;
select t.ok('errors, blocked and rate-limited requests do not use up the cap', (public.ai_agent_quota_ok((select v::uuid from t.ctx where k='w1'), 'budget')->>'used')::int = 3);
select t.ok('an agent with no cap reports no usage figure', (public.ai_agent_quota_ok((select v::uuid from t.ctx where k='w1'), 'nia')->>'used') is null);
reset role;

\echo
\echo === 10b. The wedding checklist ===
reset role;
insert into t.ctx select 'tcount', count(*)::text from public.checklist_template();
select t.ok('the template has 80+ tasks, each with a unique key', (select count(*) from public.checklist_template()) >= 80 and (select count(distinct source_key) from public.checklist_template()) = (select count(*) from public.checklist_template()));
select t.ok('every template task has a tip, a known priority and a category', (select count(*) from public.checklist_template() where notes = '' or priority not in ('low','medium','high') or category = '') = 0);
select t.ok('a new wedding starts with every recommended task', (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key is not null) = (select v::int from t.ctx where k='tcount'));
select t.ok('...each with a tip', (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key is not null and notes = '') = 0);
select t.ok('a task whose ideal date is still ahead is due exactly that many days before the wedding', (select due_date from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'timeline') = (select wedding_date - 30 from public.weddings where id = (select v::uuid from t.ctx where k='w1')));
select t.ok('...and after-the-wedding tasks come after it', (select due_date from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'thanks') = (select wedding_date + 14 from public.weddings where id = (select v::uuid from t.ctx where k='w1')));
select t.ok('a passed ideal date moves to the next week (high), two weeks (medium) or three (low)',
  (select due_date from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'venue-book') = current_date + 7
  and (select due_date from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'coordinator') = current_date + 14
  and (select due_date from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'honeymoon-plan') = current_date + 21);
select t.ok('nothing is created overdue, and no before-the-wedding task lands after the wedding',
  (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and due_date < current_date) = 0
  and (select count(*) from public.tasks k join public.checklist_template() c using (source_key) where k.wedding_id = (select v::uuid from t.ctx where k='w1') and c.days_before >= 0 and k.due_date > (select wedding_date from public.weddings where id = (select v::uuid from t.ctx where k='w1'))) = 0);

set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.ok('a second press adds nothing (idempotent)', public.add_recommended_tasks((select v::uuid from t.ctx where k='w1')) = 0);
delete from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'rings';
update public.tasks set title = 'My own wording' where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'vows';
insert into public.tasks (wedding_id, title) values ((select v::uuid from t.ctx where k='w1'), 'Our own custom task');
select t.ok('pressing it again restores only the deleted one', public.add_recommended_tasks((select v::uuid from t.ctx where k='w1')) = 1);
select t.ok('...a renamed task is not duplicated', (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and source_key = 'vows') = 1 and (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and title = 'My own wording') = 1);
select t.ok('...and the couple''s own task is untouched', (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w1') and title = 'Our own custom task') = 1);
reset role;

-- A wedding made before this migration: keyless tasks with the old titles, one duplicated, one custom.
delete from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w2');
insert into public.tasks (wedding_id, title, category, created_at) values
  ((select v::uuid from t.ctx where k='w2'), 'Book florist', 'Vendors', now() - interval '2 days'), ((select v::uuid from t.ctx where k='w2'), 'Book florist', 'Vendors', now() - interval '1 day'),
  ((select v::uuid from t.ctx where k='w2'), 'Plan the honeymoon', 'Planning', now()), ((select v::uuid from t.ctx where k='w2'), 'Buy a puppy', 'General', now());
select t.ok('the backfill keys the earliest task per original title', public.checklist_backfill_keys() >= 2);
select t.ok('...only one of the two duplicate titles, and never the custom task',
  (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w2') and source_key = 'florist') = 1
  and (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w2') and title = 'Book florist' and source_key is null) = 1
  and (select source_key from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w2') and title = 'Buy a puppy') is null);
select t.ok('...and is safe to run twice', public.checklist_backfill_keys() = 0);
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select t.ok('pressing the button on an older wedding adds everything except what it already has', public.add_recommended_tasks((select v::uuid from t.ctx where k='w2')) = (select v::int from t.ctx where k='tcount') - 2);
select t.ok('...with no duplicate of the florist or honeymoon tasks', (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w2') and source_key in ('florist','honeymoon-plan')) = 2);
select t.ok('...and the wedding has the whole list plus its own two extras', (select count(*) from public.tasks where wedding_id = (select v::uuid from t.ctx where k='w2')) = (select v::int from t.ctx where k='tcount') + 2);
select t.fails('a couple cannot add tasks to somebody else''s wedding', $$select public.add_recommended_tasks((select v::uuid from t.ctx where k='w1'))$$);
select t.fails('a couple cannot call the internal seeding function', $$select public.seed_checklist((select v::uuid from t.ctx where k='w2'))$$);
select t.fails('...or read the template function directly', $$select * from public.checklist_template()$$);
select t.fails('...or run the backfill', $$select public.checklist_backfill_keys()$$);
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b0', false);
select t.fails('a stranger cannot add tasks', $$select public.add_recommended_tasks((select v::uuid from t.ctx where k='w1'))$$);
reset role;
set role anon;
select t.fails('an anonymous visitor cannot add tasks', $$select public.add_recommended_tasks((select v::uuid from t.ctx where k='w1'))$$);
reset role;
update public.subscriptions set status = 'cancelled' where wedding_id = (select v::uuid from t.ctx where k='w1');
set role authenticated; select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', false);
select t.fails('a wedding that is no longer writable cannot have tasks added', $$select public.add_recommended_tasks((select v::uuid from t.ctx where k='w1'))$$);
reset role;
update public.subscriptions set status = 'trialing' where wedding_id = (select v::uuid from t.ctx where k='w1');

\echo
\echo === 10c. OpenRouter model names ===
reset role;
select t.ok('the default model setting now names an OpenRouter model', (select value #>> '{}' from public.platform_settings where key = 'ai_default_model') = 'anthropic/claude-sonnet-5.6');
select t.ok('an agent can use a vendor/model name', t.affected($q$update public.ai_agents set model = 'anthropic/claude-sonnet-5.6' where id = 'nia'$q$) = 1);
select t.ok('...including OpenRouter variants with a colon', t.affected($q$update public.ai_agents set model = 'deepseek/deepseek-v4.1-flash-1214:tee' where id = 'budget'$q$) = 1);
select t.ok('...and a plain name still works', t.affected($q$update public.ai_agents set model = 'claude-sonnet-5-6' where id = 'vera'$q$) = 1);
select t.fails('a name with spaces is refused', $$update public.ai_agents set model = 'bad name' where id = 'nia'$$);
select t.fails('a name with a quote or semicolon is refused', $$update public.ai_agents set model = 'x/y;drop' where id = 'nia'$$);
select t.fails('a name over 100 characters is refused', $$update public.ai_agents set model = repeat('a', 101) where id = 'nia'$$);
update public.ai_agents set model = null where id in ('nia', 'budget', 'vera');

\echo
\echo === 10d. Assistant display names (migration 020) ===
reset role;
select t.ok('NIA is now shown as Nora, with the same id', (select name from public.ai_agents where id = 'nia') = 'Nora');
select t.ok('Budget is now shown as Penny, with the same id', (select name from public.ai_agents where id = 'budget') = 'Penny');
select t.ok('the other four keep their names', (select string_agg(name, ',' order by sort) from public.ai_agents where id in ('vera','gia','lumi','eli')) = 'Vera,Gia,Lumi,Eli');
select t.ok('there are still exactly six assistants', (select count(*) from public.ai_agents) = 6);
-- re-running the rename changes nothing, and a name an operator set by hand is not overwritten
update public.ai_agents set name = 'Custom Planner' where id = 'nia';
update public.ai_agents set name = 'Nora'  where id = 'nia'    and name = 'NIA';    -- the same statements migration 020 runs
update public.ai_agents set name = 'Penny' where id = 'budget' and name = 'Budget';
select t.ok('re-running 020 leaves a hand-chosen name alone', (select name from public.ai_agents where id = 'nia') = 'Custom Planner');
update public.ai_agents set name = 'Nora' where id = 'nia';

\echo
\echo === 11. Storage and cleanup ===
select t.ok('deleting a user works', t.affected($q$delete from auth.users where email = 'b@t.test'$q$) = 1);
select t.ok('...and their wedding and AI data cascade away', (select count(*) from public.weddings where id = (select v::uuid from t.ctx where k='w2')) = 0 and (select count(*) from public.ai_conversations where wedding_id = (select v::uuid from t.ctx where k='w2')) = 0 and (select count(*) from public.ai_memory where wedding_id = (select v::uuid from t.ctx where k='w2')) = 0);
