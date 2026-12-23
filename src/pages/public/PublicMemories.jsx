import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Page, Spin, Unavailable, usePublicWedding } from './PublicShell'

export default function PublicMemories() {
  const { slug } = useParams()
  const { loading, data, error } = usePublicWedding(slug)
  const [msgs, setMsgs] = useState([])
  const [f, setF] = useState({ name: '', message: '' })
  const [note, setNote] = useState(null)
  const load = () => supabase.rpc('list_guestbook', { p_slug: slug }).then(({ data: d }) => setMsgs(d ?? []))
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [slug])
  if (loading) return <Spin />
  if (!data) return <Unavailable error={error} />
  const post = async (e) => {
    e.preventDefault(); setNote(null)
    const { error: er } = await supabase.rpc('post_guestbook', { p_slug: slug, p_name: f.name, p_message: f.message })
    if (er) return setNote({ bad: true, t: 'We couldn’t post your message. Please check both fields.' })
    setF({ name: '', message: '' }); setNote({ t: 'Thank you! Your message was added.' }); load()
  }
  const upload = async (file) => {
    setNote(null)
    if (!file) return
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 5 * 1048576) return setNote({ bad: true, t: 'Please choose a JPG, PNG, WebP or GIF under 5 MB.' })
    const ext = file.type.split('/')[1]
    const path = `${data.wedding_id}/guest/${crypto.randomUUID()}.${ext}`
    const { error: up } = await supabase.storage.from('wedding-media').upload(path, file, { contentType: file.type })
    if (up) return setNote({ bad: true, t: 'We couldn’t upload that photo. Photo sharing may be closed.' })
    const { error: reg } = await supabase.rpc('register_guest_photo', { p_slug: slug, p_path: path, p_name: f.name })
    setNote(reg ? { bad: true, t: 'Upload failed. Please try again.' } : { t: 'Thank you! Your photo was shared with the couple.' })
  }
  const inputCls = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2.5 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'
  return (
    <Page title={`Memories · ${data.couple_name}`}>
      <div className="mx-auto max-w-lg px-5 py-12">
        <h1 className="text-center font-display text-4xl font-semibold text-forest">Memories</h1>
        <p className="mt-1 text-center text-forest/70">{data.couple_name}</p>
        {data.guestbook ? (
          <form onSubmit={post} className="mt-8 space-y-3 rounded-2xl border border-line bg-warm p-6">
            <h2 className="font-display text-2xl font-semibold text-forest">Sign the guestbook</h2>
            <div><label htmlFor="gn" className="text-sm font-medium text-forest">Your name</label><input id="gn" value={f.name} maxLength={80} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} className={inputCls} /></div>
            <div><label htmlFor="gm" className="text-sm font-medium text-forest">Message</label><textarea id="gm" rows={3} maxLength={1000} value={f.message} onChange={(e) => setF((x) => ({ ...x, message: e.target.value }))} className={inputCls} /></div>
            <button className="rounded-md bg-forest px-5 py-2.5 text-sm font-semibold text-warm hover:bg-deep">Post message</button>
          </form>) : <p className="mt-8 text-center text-forest/70">The guestbook isn&rsquo;t open for this wedding.</p>}
        {data.photos && <div className="mt-6 rounded-2xl border border-line bg-warm p-6"><h2 className="font-display text-2xl font-semibold text-forest">Share a photo</h2><p className="mt-1 text-xs text-forest/60">Add your name above (optional), then choose an image (max 5 MB).</p><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Upload a photo" onChange={(e) => upload(e.target.files?.[0])} className="mt-3 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-sage file:px-3 file:py-2 file:font-semibold" /></div>}
        {note?.t && <p role="status" className={`mt-4 rounded-md border px-3 py-2 text-sm ${note.bad ? 'border-clay/30 bg-clay/5' : 'border-forest/20 bg-sage/60'} text-forest`}>{note.t}</p>}
        <ul className="mt-6 space-y-3">{msgs.map((m, i) => <li key={i} className="rounded-xl border border-line bg-warm p-4"><p className="whitespace-pre-line text-sm text-forest">{m.message}</p><p className="mt-2 text-xs font-semibold text-forest/60">— {m.name}</p></li>)}</ul>
        <p className="mt-8 text-center"><Link to={`/w/${slug}`} className="text-sm text-forest/70 underline">Back to the invitation</Link></p>
      </div>
    </Page>
  )
}
