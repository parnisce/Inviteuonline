import { useMemo } from 'react'
import { supabase, SUPABASE_URL } from '@/lib/supabase'
import { SITE } from '@/lib/site'
import { DEFAULT_URL } from '@/data/seo'
import { allProbes, classify, needsRunning } from '@/lib/dbSetup'
import useAsync from '../useAsync'
import { BROWSER_FUNCTIONS, SERVER_ONLY_FUNCTIONS, probeFunction, settingsChecks } from '../systemChecks'
import { Badge, Btn, Card, ErrorBox, Loading, PageHeader, StatCard } from '../ui'

const DB_TONE = { applied: 'green', missing: 'red', partial: 'gold', unchecked: 'gray' }
const DB_LABEL = { applied: 'Applied', missing: 'Not run', partial: 'Partly applied', unchecked: 'Cannot be checked' }
const SET_TONE = { ok: 'green', warn: 'gold', info: 'gray' }
const SET_LABEL = { ok: 'Set', warn: 'Needs attention', info: 'Optional' }

export default function SystemCheck() {
  const db = useAsync(async () => {
    const { data, error } = await supabase.rpc('admin_schema_check', { p_probes: allProbes() })
    if (error) throw error
    return classify(data ?? [])
  }, [])
  const fns = useAsync(async () => Promise.all(BROWSER_FUNCTIONS.map(async (f) => ({ ...f, ...(await probeFunction(`${SUPABASE_URL}/functions/v1/${f.name}`)) }))), [])
  const settings = useMemo(() => settingsChecks(import.meta.env, SITE, DEFAULT_URL), [])

  const todo = db.data ? needsRunning(db.data) : []
  const fnMissing = (fns.data ?? []).filter((f) => !f.reachable)
  const warn = settings.filter((s) => s.state === 'warn').length
  const recheck = () => { db.reload(); fns.reload() }

  return (
    <>
      <PageHeader title="System check" subtitle="Whether the database updates, server functions and site settings are in place. It only reads; nothing here changes anything." actions={<Btn variant="ghost" onClick={recheck}>Check again</Btn>} />
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Database updates to run" value={db.loading ? '…' : db.error ? '?' : todo.length} hint={todo.length ? todo.map((r) => r.file.slice(0, 3)).join(', ') : 'None'} />
          <StatCard label="Server functions not reachable" value={fns.loading ? '…' : fnMissing.length} hint={fnMissing.length ? fnMissing.map((f) => f.name).join(', ') : 'All checkable ones answer'} />
          <StatCard label="Settings needing attention" value={warn} hint="See the settings below" />
        </div>

        <Card title="Database updates">
          {db.loading ? <Loading /> : db.error ? <ErrorBox error={db.error} onRetry={db.reload} /> : (
            <>
              {todo.length > 0 && (
                <div role="alert" className="mb-4 rounded-lg border border-gold/40 bg-gold/10 p-3 text-sm text-forest">
                  <b>{todo.length} database update{todo.length > 1 ? 's' : ''} not run yet.</b> In Supabase open <b>SQL Editor → New query</b>, paste the file named below (every one is safe to run again), and press Run. To run everything from migration 009 in one go, paste <code>supabase/UPGRADE_FROM_008.sql</code>.
                </div>
              )}
              <div className="divide-y divide-line">
                {db.data.map((r) => (
                  <div key={r.file} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0"><p className="font-medium text-forest">{r.label}</p><p className="truncate font-mono text-xs text-forest/55">{r.file}{r.status === 'partial' || r.status === 'missing' ? ` · missing ${r.missing.map((p) => p.split(':')[1]).join(', ')}` : ''}</p></div>
                    <Badge tone={DB_TONE[r.status]}>{DB_LABEL[r.status]}</Badge>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-forest/55">&ldquo;Cannot be checked&rdquo; updates only change data or replace a function, so they leave nothing to look for. Running them again is always safe.</p>
            </>
          )}
        </Card>

        <Card title="Server functions">
          {fns.loading ? <Loading /> : (
            <div className="divide-y divide-line">
              {fns.data.map((f) => (
                <div key={f.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0"><p className="font-mono text-forest">{f.name}</p><p className="text-xs text-forest/60">{f.needs}</p></div>
                  {f.reachable ? <Badge tone="green">Deployed</Badge> : <Badge tone="gold">Not reachable</Badge>}
                </div>
              ))}
              {SERVER_ONLY_FUNCTIONS.map((f) => (
                <div key={f.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0"><p className="font-mono text-forest">{f.name}</p><p className="text-xs text-forest/60">{f.needs}</p></div>
                  <Badge tone="gray">Not checkable here</Badge>
                </div>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-forest/55">&ldquo;Not reachable&rdquo; means the function is not deployed (or your network blocked the check). Deploy with <code>npx supabase functions deploy &lt;name&gt;</code>. Payment functions are only needed once payments are switched on.</p>
        </Card>

        <Card title="Site settings">
          <p className="mb-2 text-xs text-forest/55">As built into the version of the site you are viewing. Change them in Cloudflare Pages → Settings → Variables, then deploy again.</p>
          <div className="divide-y divide-line">
            {settings.map((s) => (
              <div key={s.label} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-sm">
                <div className="min-w-0 flex-1"><p className="font-medium text-forest">{s.label}</p><p className="text-xs text-forest/65">{s.detail}</p></div>
                <Badge tone={SET_TONE[s.state]}>{SET_LABEL[s.state]}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  )
}
