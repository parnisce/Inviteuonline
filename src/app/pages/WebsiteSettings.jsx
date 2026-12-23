import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, ErrorBox, FormField, Loading, PageHeader, useToast } from '@/admin/ui'
import { Qr } from '@/components/Mock'
import { useWedding } from '../WeddingContext'
import { friendlyDbError, publicUrl } from '../lib'

const toLocal = (iso) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '')

export default function WebsiteSettings() {
  const { wedding: w, can, writable, reload: reloadWedding } = useWedding()
  const toast = useToast()
  const { data: site, error, loading, reload } = useAsync(async () => unwrap(await supabase.from('wedding_websites').select('*').eq('wedding_id', w.id).single()), [w.id])
  const [f, setF] = useState(null)
  const [slug, setSlug] = useState(w.slug)
  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    if (site) setF({ rsvp_enabled: site.rsvp_enabled, rsvp_deadline: toLocal(site.rsvp_deadline), open_party_max: site.open_party_max })
  }, [site])
  if (loading || !f) return error ? <ErrorBox error={error} onRetry={reload} /> : <Loading />
  const url = publicUrl(slug === w.slug ? w.slug : slug)
  const saveRsvp = async () => {
    const { error: e } = await supabase.from('wedding_websites').update({ rsvp_enabled: f.rsvp_enabled, rsvp_deadline: f.rsvp_deadline ? new Date(f.rsvp_deadline).toISOString() : null, open_party_max: Number(f.open_party_max) || 1 }).eq('wedding_id', w.id)
    if (e) toast(friendlyDbError(e), 'error'); else { toast('RSVP settings saved.'); reload() }
  }
  const saveSlug = async () => {
    const { error: e } = await supabase.from('weddings').update({ slug: slug.trim().toLowerCase() }).eq('id', w.id)
    if (e) toast(friendlyDbError(e), 'error'); else { toast('Web address updated.'); reloadWedding() }
  }
  const downloadQr = async () => { const a = Object.assign(document.createElement('a'), { href: await QRCode.toDataURL(publicUrl(w.slug), { margin: 2, width: 800 }), download: `${w.slug}-invitation-qr.png` }); a.click() }
  return (
    <div className="space-y-6">
      <PageHeader title="Website Settings" subtitle="Your public address, QR code and RSVP rules." actions={<Badge tone={site.is_published ? 'green' : 'gray'}>{site.is_published ? 'Published' : 'Not published'}</Badge>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Web address & QR code">
          <div className="space-y-3"><div><label htmlFor="slug" className="text-sm font-medium text-forest">Personalized URL</label>
            <div className="mt-1 flex items-center gap-2"><span className="text-sm text-forest/60">/w/</span><input id="slug" value={slug} disabled={!can('custom_url') || !writable} onChange={(e) => setSlug(e.target.value)} className="w-full rounded-md border border-line bg-warm px-3 py-2 text-sm disabled:opacity-60" /></div>
            <p className="mt-1 text-xs text-forest/55">{can('custom_url') ? 'Lowercase letters, numbers and hyphens.' : 'Custom web addresses are part of the Pro plan. Your current address was generated for you.'}</p></div>
            {can('custom_url') && slug !== w.slug && <Btn onClick={saveSlug}>Save address</Btn>}</div>
          <div className="mt-5 flex items-center gap-4"><Qr value={publicUrl(w.slug)} className="h-28 w-28" /><div className="text-sm"><p className="break-all text-forest/70">{url.replace(/^https?:\/\//, '')}</p><div className="mt-2 flex gap-2"><Btn variant="ghost" className="!py-1 text-xs" onClick={() => navigator.clipboard.writeText(publicUrl(w.slug)).then(() => toast('Link copied.'))}>Copy link</Btn><Btn variant="ghost" className="!py-1 text-xs" onClick={downloadQr}>Download QR</Btn></div></div></div>
        </Card>
        <Card title="RSVP rules"><div className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-forest"><input type="checkbox" checked={f.rsvp_enabled} disabled={!writable} onChange={(e) => setF({ ...f, rsvp_enabled: e.target.checked })} className="h-4 w-4 accent-forest" />Accept online RSVPs</label>
          {!can('rsvp') && <p className="text-xs text-forest/60">Online RSVP is included in the Pro and Premium plans.</p>}
          <FormField f={{ name: 'dl', label: 'RSVP deadline', type: 'datetime-local' }} value={f.rsvp_deadline} onChange={(v) => setF({ ...f, rsvp_deadline: v })} />
          <FormField f={{ name: 'pm', label: 'Max party size for guests using the public link', type: 'number', help: 'Guests with a personal link use their own plus-one allowance.' }} value={f.open_party_max} onChange={(v) => setF({ ...f, open_party_max: v })} />
          <Btn disabled={!writable} onClick={saveRsvp}>Save RSVP rules</Btn></div></Card>
      </div>
      <ResourcePage table="rsvp_questions" title="Custom RSVP questions" subtitle="Extra questions guests answer when they attend." order="sort" ascending scope={{ wedding_id: w.id }} canWrite={writable} canDelete createLabel="Add question" defaults={{ sort: 0, is_required: false }}
        columns={[{ header: 'Question', accessorKey: 'question' }, { header: 'Required', accessorKey: 'is_required', cell: ({ getValue }) => (getValue() ? 'Yes' : 'No') }, { header: 'Order', accessorKey: 'sort' }]}
        fields={[{ name: 'question', label: 'Question', required: true }, { name: 'is_required', label: 'Required', type: 'checkbox' }, { name: 'sort', label: 'Order', type: 'number' }]} empty="No custom questions." />
    </div>
  )
}
