import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import InvitationView from '@/components/InvitationView'
import { TEMPLATES } from '@/data/templates'
import { sampleInvitation } from '@/data/sampleInvitation'
import { useSeo } from '@/lib/useSeo'

const identity = (p) => p
const OPENING = [['default', 'Template default'], ['envelope', 'Envelope'], ['card', 'Card'], ['none', 'No cover']]

/** Public, read-only demo of one template filled with sample content (nothing here is saved or sent). */
export default function TemplateDemo() {
  useSeo(t ? `/templates/preview/${t.id}` : { title: 'Template not found · EverAfter' })
  const { id } = useParams()
  const t = TEMPLATES.find((x) => x.id === id)
  const nav = useNavigate()
  const [q, setQ] = useSearchParams()
  const [device, setDevice] = useState('phone')
  const cover = ['envelope', 'card', 'none'].includes(q.get('cover')) ? q.get('cover') : 'default'
  const data = useMemo(() => (t ? sampleInvitation(t, { cover: cover === 'default' ? undefined : cover }) : null), [t, cover])
  if (!t) return <Navigate to="/templates" replace />
  const seg = (on) => `rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${on ? 'bg-forest text-warm' : 'text-forest hover:bg-sage'}`
  return (
    <div className="min-h-screen bg-[#E9E4D9]">
      <div className="sticky top-0 z-40 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-warm/95 px-4 py-2.5 backdrop-blur">
        <Link to="/templates" className="text-sm font-medium text-forest hover:underline">← All templates</Link>
        <p className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-forest">{t.name}<span className="ml-2 text-xs font-sans font-normal text-forest/60">Sample invitation · placeholder content</span></p>
        <div className="flex rounded-full border border-line p-0.5" role="group" aria-label="Preview size">{[['phone', 'Phone'], ['desktop', 'Desktop']].map(([k, l]) => <button key={k} type="button" aria-pressed={device === k} onClick={() => setDevice(k)} className={seg(device === k)}>{l}</button>)}</div>
        <label className="flex items-center gap-2 text-xs font-medium text-forest">Opening
          <select value={cover} onChange={(e) => setQ(e.target.value === 'default' ? {} : { cover: e.target.value }, { replace: true })} className="rounded-md border border-line bg-warm px-2 py-1.5 text-xs">{OPENING.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <button type="button" onClick={() => nav('/register')} className="rounded-md bg-forest px-4 py-2 text-sm font-semibold text-warm hover:bg-deep">Use this design</button>
      </div>
      <div className={device === 'phone' ? 'mx-auto my-6 w-full max-w-[430px] overflow-hidden rounded-[2rem] border border-line shadow-2xl' : 'w-full'}>
        <InvitationView key={`${t.id}-${cover}-${device}`} data={data} mediaUrl={identity} demo />
      </div>
    </div>
  )
}
