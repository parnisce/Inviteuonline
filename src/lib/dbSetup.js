// What each database update (migration) creates, so the app can tell whether an update has been run and can explain
// "could not find the function ..." in plain words. Pure data and functions with no imports, so tests can run them.
//
// When you add a migration, add an entry here (a test fails if you forget, or list something the migration does not create).
// probes: table:name, fn:name or ext:name (written as strings below). Leave it empty for a migration that only changes data or replaces a function.
export const MIGRATIONS = [
  { file: 'profiles.sql', label: 'Profiles', probes: ['table:profiles'] },
  { file: '001_plans.sql', label: 'Plans and pricing', probes: ['table:plans'] },
  { file: '002_roles_and_profiles.sql', label: 'Roles and sign-up', probes: ['table:user_roles', 'fn:handle_new_user'] },
  { file: '003_admin.sql', label: 'Admin area, subscriptions and payments', probes: ['table:subscriptions', 'table:payments', 'fn:is_super_admin'] },
  { file: '004_couple_app.sql', label: 'Couple workspace', probes: ['table:wedding_members', 'fn:is_wedding_member'] },
  { file: '005_integrations.sql', label: 'Email queue and rate limits', probes: ['table:email_queue', 'table:rate_limits', 'fn:rate_limit'] },
  { file: '006_fix_create_wedding.sql', label: 'Workspace creation fix', probes: [] },
  { file: '007_background_music.sql', label: 'Background music storage', probes: [] },
  { file: '008_rename_nuptera.sql', label: 'Rename to Nuptera', probes: [] },
  { file: '009_ai_foundation.sql', label: 'AI Copilot', probes: ['table:ai_agents', 'table:ai_conversations', 'fn:ai_status'] },
  { file: '010_ai_automations.sql', label: 'AI reminders and reports', probes: ['table:ai_jobs', 'table:ai_recommendations', 'fn:ai_claim_jobs'] },
  { file: '011_ai_admin.sql', label: 'Admin AI management', probes: ['fn:ai_agent_quota_ok', 'fn:admin_ai_overview'] },
  { file: '012_ai_semantic_memory.sql', label: 'AI memory search', probes: ['ext:vector', 'table:ai_memory_embeddings', 'fn:ai_match_memories'] },
  { file: '013_ai_admin_series.sql', label: 'Admin AI daily chart', probes: [] },
  { file: '014_guest_upload_slots.sql', label: 'Guest photo upload slots', probes: ['table:guest_upload_slots', 'fn:guest_slot_open'] },
  { file: '015_guest_upload_captcha.sql', label: 'Guest photo CAPTCHA', probes: [] },
  { file: '016_admin_users_inquiries.sql', label: 'All users and Inquiries', probes: ['table:contact_inquiries', 'fn:admin_users', 'fn:submit_inquiry'] },
  { file: '017_admin_attention.sql', label: 'Admin dashboard counts', probes: ['fn:admin_attention'] },
  { file: '018_checklist.sql', label: 'Full wedding checklist', probes: ['fn:checklist_template', 'fn:add_recommended_tasks'] },
  { file: '019_ai_model_names.sql', label: 'AI model names', probes: [] },
  { file: '020_rename_assistants.sql', label: 'Assistant names', probes: [] },
  { file: '021_admin_wedding_detail.sql', label: 'Admin wedding page', probes: ['fn:admin_wedding_detail'] },
  { file: '022_schema_check.sql', label: 'System check', probes: ['fn:admin_schema_check'] },
]

export const allProbes = () => [...new Set(MIGRATIONS.flatMap((m) => m.probes))]

/** found: the probes the database reported as present. Returns one row per migration with its status. */
export function classify(found) {
  const have = new Set(found)
  return MIGRATIONS.map((m) => {
    const present = m.probes.filter((p) => have.has(p))
    const status = m.probes.length === 0 ? 'unchecked' : present.length === m.probes.length ? 'applied' : present.length === 0 ? 'missing' : 'partial'
    return { ...m, status, missing: m.probes.filter((p) => !have.has(p)) }
  })
}

export const needsRunning = (rows) => rows.filter((r) => r.status === 'missing' || r.status === 'partial')

const migrationFor = (kind, name) => MIGRATIONS.find((m) => m.probes.includes(`${kind}:${name}`))

/** Turns a database "could not find ..." error into plain words naming the update to run; null for any other error. */
export function explainDbError(message) {
  const text = String(message ?? '')
  const m = text.match(/Could not find the function public\.([a-z0-9_]+)/i)
    ?? text.match(/function public\.([a-z0-9_]+)\(.*\) does not exist/i)
  const t = text.match(/Could not find the table 'public\.([a-z0-9_]+)'/i) ?? text.match(/relation "public\.([a-z0-9_]+)" does not exist/i)
  if (!m && !t) return null
  const mig = m ? migrationFor('fn', m[1]) : migrationFor('table', t[1])
  return mig
    ? `This feature needs a database update that has not been run yet (${mig.file}). The site owner can run it in Supabase, then reload.`
    : 'This feature needs a database update that has not been run yet. The site owner can run supabase/UPGRADE_FROM_008.sql in Supabase, then reload.'
}

const FRIENDLY_STATUS = new Set([400, 404])
/** A fetch for the Supabase client: the same, except that "could not find ..." errors from the data API read in plain words. */
export function friendlyFetch(inner = (...a) => fetch(...a)) {
  return async (input, init) => {
    const res = await inner(input, init)
    try {
      const url = typeof input === 'string' ? input : input?.url ?? ''
      if (res.ok || !FRIENDLY_STATUS.has(res.status) || !url.includes('/rest/v1/')) return res
      const body = await res.clone().json()
      const text = explainDbError(body?.message)
      if (!text) return res
      const headers = new Headers(res.headers); headers.delete('content-length')
      return new Response(JSON.stringify({ ...body, message: text, details: body.message }), { status: res.status, statusText: res.statusText, headers })
    } catch { return res }
  }
}
