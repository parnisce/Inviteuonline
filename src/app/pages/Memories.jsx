import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import ResourcePage from '@/admin/ResourcePage'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, Empty, ErrorBox, Loading, PageHeader, useToast } from '@/admin/ui'
import { Qr } from '@/components/Mock'
import { dateTimeFmt } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'
import { friendlyDbError, mediaUrl } from '../lib'

export default function Memories() {
  const { wedding: w, can, writable } = useWedding()
  const toast = useToast()
  const [tick, setTick] = useState(0)
  const link = `${window.location.origin}/w/${w.slug}/memories`
  const { data: photos, error, loading, reload } = useAsync(async () => unwrap(await supabase.from('wedding_media').select('*').eq('wedding_id', w.id).eq('kind', 'guest_photo').order('created_at', { ascending: false })), [w.id, tick])
  const act = async (fn) => { const { error: e } = await fn; if (e) toast(friendlyDbError(e), 'error'); reload() }
  if (!can('guestbook') && !can('photos')) return <div className="mx-auto max-w-lg rounded-xl border border-gold/50 bg-warm p-8 text-center"><h2 className="font-display text-2xl font-semibold text-forest">Memories are part of the Premium plan</h2><p className="mt-2 text-sm text-forest/75">The guestbook, guest photo sharing and QR photo link are included with Premium. Existing data is never deleted.</p><a href="/app/subscription" className="mt-4 inline-block rounded-md bg-forest px-5 py-2.5 text-sm font-semibold text-warm">View plans</a></div>
  return (
    <div className="space-y-6">
      <PageHeader title="Memories" subtitle="Your digital guestbook and guest photo sharing." />
      <Card title="Share with guests"><div className="flex flex-wrap items-center gap-5"><Qr value={link} className="h-28 w-28" /><div className="text-sm"><p className="max-w-sm text-forest/75">Print this QR code on table cards. Guests scan it to sign the guestbook and upload photos.</p><p className="mt-2 break-all text-forest/60">{link.replace(/^https?:\/\//, '')}</p><Btn variant="ghost" className="mt-2 !py-1 text-xs" onClick={() => navigator.clipboard.writeText(link).then(() => toast('Link copied.'))}>Copy link</Btn></div></div></Card>
      <ResourcePage table="guestbook_messages" title="Guestbook" subtitle="Hide anything you'd rather not display." order="created_at" scope={{ wedding_id: w.id }} canWrite={writable && can('guestbook')} canCreate={false} canDelete onChange={() => setTick((x) => x + 1)}
        rowActions={(row, refresh, t) => <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={async () => { const { error: e } = await supabase.from('guestbook_messages').update({ is_approved: !row.is_approved }).eq('id', row.id); if (e) t(friendlyDbError(e), 'error'); else refresh() }}>{row.is_approved ? 'Hide' : 'Show'}</Btn>}
        columns={[{ header: 'From', accessorKey: 'author_name', cell: ({ getValue }) => <b>{getValue()}</b> }, { header: 'Message', accessorKey: 'message' }, { header: 'Shown', accessorKey: 'is_approved', cell: ({ getValue }) => <Badge tone={getValue() ? 'green' : 'gray'}>{getValue() ? 'visible' : 'hidden'}</Badge> }, { header: 'When', accessorKey: 'created_at', cell: ({ getValue }) => dateTimeFmt(getValue()) }]}
        fields={[{ name: 'author_name', label: 'From', readonly: true }, { name: 'message', label: 'Message', readonly: true }]} empty="No messages yet." />
      <Card title="Guest photos">{loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : !photos.length ? <Empty>No guest photos yet.</Empty> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">{photos.map((p) => <li key={p.id} className="rounded-lg border border-line p-1.5"><img src={mediaUrl(p.path)} alt={`Shared by ${p.uploader_name || 'a guest'}`} loading="lazy" className="aspect-square w-full rounded object-cover" /><p className="mt-1 truncate text-xs text-forest/65">{p.uploader_name || 'Guest'}</p>
          {writable && <div className="mt-1 flex gap-2 text-xs"><button type="button" className="underline" onClick={() => act(supabase.from('wedding_media').update({ is_approved: !p.is_approved }).eq('id', p.id))}>{p.is_approved ? 'Hide' : 'Approve'}</button><button type="button" className="text-clay underline" onClick={async () => { await supabase.storage.from('wedding-media').remove([p.path]); act(supabase.from('wedding_media').delete().eq('id', p.id)) }}>Delete</button></div>}</li>)}</ul>)}</Card>
    </div>
  )
}
