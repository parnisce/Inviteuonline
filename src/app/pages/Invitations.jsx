import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, ErrorBox, FormField, Loading, PageHeader, useToast } from '@/admin/ui'
import InvitationPreview from '@/components/InvitationPreview'
import { TEMPLATES } from '@/data/templates'
import { useWedding } from '../WeddingContext'
import { friendlyDbError, mediaUrl, publicUrl } from '../lib'

const lines = (v) => (Array.isArray(v) ? v.join('\n') : '')
const toArr = (s) => String(s).split('\n').map((x) => x.trim()).filter(Boolean)

export default function Invitations() {
  const { wedding: w, writable, can } = useWedding()
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(async () => {
    const [site, tpl, media] = await Promise.all([supabase.from('wedding_websites').select('*').eq('wedding_id', w.id).single(), supabase.from('invitation_templates').select('slug,name,category,is_premium').eq('is_published', true), supabase.from('wedding_media').select('*').eq('wedding_id', w.id).eq('kind', 'gallery').order('created_at')])
    return { site: unwrap(site), tpl: unwrap(tpl), media: unwrap(media) }
  }, [w.id])
  const [draft, setDraft] = useState(null)
  const [device, setDevice] = useState('mobile')
  const [full, setFull] = useState(false)
  useEffect(() => { if (!full) return; const k = (e) => e.key === 'Escape' && setFull(false); document.addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', k); document.body.style.overflow = o } }, [full])
  const [busy, setBusy] = useState(false)
  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    if (data && !draft) setDraft({ template: data.site.template, theme: data.site.theme ?? {}, content: { headline: '', tagline: '', story: '', map_url: '', dress_code: '', gift_info: '', ...data.site.content, scheduleText: lines(data.site.content?.schedule), entourageText: lines(data.site.content?.entourage) } })
  }, [data, draft])
  const templates = useMemo(() => (data?.tpl?.length ? data.tpl.map((t) => ({ id: t.slug, name: t.name, premium: t.is_premium })) : TEMPLATES.map((t) => ({ id: t.id, name: t.name, premium: false }))), [data])
  if (loading || !draft) return error ? <ErrorBox error={error} onRetry={reload} /> : <Loading />
  const set = (k) => (v) => setDraft((d) => ({ ...d, content: { ...d.content, [k]: v } }))
  const theme = (k) => (v) => setDraft((d) => ({ ...d, theme: { ...d.theme, [k]: v } }))
  const content = () => { const { scheduleText, entourageText, ...rest } = draft.content; return { ...rest, schedule: toArr(scheduleText), entourage: toArr(entourageText) } }
  const save = async () => {
    setBusy(true)
    const { error: e } = await supabase.from('wedding_websites').update({ template: draft.template, theme: draft.theme, content: content() }).eq('wedding_id', w.id)
    setBusy(false); if (e) toast(friendlyDbError(e), 'error'); else { toast('Invitation saved.'); reload() }
  }
  const publish = async (v) => {
    setBusy(true)
    const { error: e } = await supabase.from('wedding_websites').update({ is_published: v, template: draft.template, theme: draft.theme, content: content() }).eq('wedding_id', w.id)
    setBusy(false); if (e) toast(friendlyDbError(e), 'error'); else { toast(v ? 'Published — your invitation is live.' : 'Unpublished.'); reload() }
  }
  const addPhotos = async (files) => {
    for (const file of Array.from(files).slice(0, 12)) {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 5 * 1048576) { toast(`${file.name}: use JPG/PNG/WebP/GIF under 5 MB.`, 'error'); continue }
      const path = `${w.id}/gallery/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, '_')}`
      const { error: up } = await supabase.storage.from('wedding-media').upload(path, file, { contentType: file.type })
      if (up) { toast(friendlyDbError(up), 'error'); continue }
      const { error: ins } = await supabase.from('wedding_media').insert({ wedding_id: w.id, path, kind: 'gallery' })
      if (ins) toast(friendlyDbError(ins), 'error')
    }
    reload()
  }
  const removePhoto = async (m) => { await supabase.storage.from('wedding-media').remove([m.path]); const { error: e } = await supabase.from('wedding_media').delete().eq('id', m.id); if (e) toast(friendlyDbError(e), 'error'); reload() }
  const pub = data.site.is_published
  const preview = { couple_name: w.couple_name, wedding_date: w.wedding_date, venue: w.venue, slug: w.slug, template: draft.template, theme: draft.theme, content: { ...content() }, rsvp_open: data.site.rsvp_enabled, gallery: data.media.map((m) => m.path) }
  const ro = !writable
  return (
    <>
      <PageHeader title="Digital Invitation" subtitle={<>Design your wedding website. Public link: <a className="underline" href={publicUrl(w.slug)} target="_blank" rel="noopener noreferrer">{publicUrl(w.slug).replace(/^https?:\/\//, '')}</a></>}
        actions={<><Badge tone={pub ? 'green' : 'gray'}>{pub ? 'Published' : 'Draft'}</Badge><Btn variant="ghost" disabled={busy || ro} onClick={save}>Save draft</Btn>{pub ? <Btn variant="ghost" disabled={busy || ro} onClick={() => publish(false)}>Unpublish</Btn> : <Btn disabled={busy || ro} onClick={() => publish(true)}>Save &amp; publish</Btn>}</>} />
      {!can('invitation') && writable && <p className="mb-4 rounded-md border border-gold/50 bg-gold/15 px-4 py-3 text-sm text-forest">Publishing digital invitations is part of the Pro and Premium plans. You can design now; publish after upgrading.</p>}
      <div className={`grid gap-6 ${device === 'mobile' ? 'xl:grid-cols-[minmax(0,26rem)_1fr]' : ''}`}>
        <div className={device === 'mobile' ? 'space-y-4' : 'grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3'}>
          <Card title="Template"><div className="grid grid-cols-2 gap-2">{templates.map((t) => { const locked = t.premium && !can('premium_templates'); return (
            <button key={t.id} type="button" disabled={locked || ro} aria-pressed={draft.template === t.id} onClick={() => setDraft((d) => ({ ...d, template: t.id }))} className={`rounded-md border px-3 py-2.5 text-left text-sm font-semibold disabled:opacity-50 ${draft.template === t.id ? 'border-forest bg-sage/60' : 'border-line hover:border-forest'}`}>{t.name}{locked && <span className="block text-[0.65rem] font-normal text-forest/60">Premium plan</span>}</button>) })}</div></Card>
          <Card title="Wording"><div className="space-y-3">
            <FormField f={{ name: 'headline', label: 'Headline (default: couple names)' }} value={draft.content.headline} onChange={set('headline')} />
            <FormField f={{ name: 'tagline', label: 'Small heading above names', help: 'e.g. “Together with their families”' }} value={draft.content.tagline} onChange={set('tagline')} />
            <FormField f={{ name: 'story', label: 'Our story', type: 'textarea', rows: 4 }} value={draft.content.story} onChange={set('story')} /></div></Card>
          <Card title="Details"><div className="space-y-3">
            <FormField f={{ name: 'sched', label: 'Schedule — one per line', type: 'textarea', rows: 4, help: 'Format: 3:00 PM | Ceremony' }} value={draft.content.scheduleText} onChange={set('scheduleText')} />
            <FormField f={{ name: 'ent', label: 'Entourage — one per line', type: 'textarea', rows: 4, help: 'e.g. Maid of Honor: Jane Doe' }} value={draft.content.entourageText} onChange={set('entourageText')} />
            <FormField f={{ name: 'map', label: 'Map link (https://…)', help: 'Leave blank to search the venue name on Google Maps.' }} value={draft.content.map_url} onChange={set('map_url')} />
            <FormField f={{ name: 'dress', label: 'Dress code' }} value={draft.content.dress_code} onChange={set('dress_code')} />
            <FormField f={{ name: 'gift', label: 'Gift information', type: 'textarea', rows: 3 }} value={draft.content.gift_info} onChange={set('gift_info')} /></div></Card>
          <Card title="Colors & typography"><div className="grid grid-cols-3 gap-3 text-xs">{[['bg', 'Background'], ['ink', 'Text'], ['accent', 'Accent']].map(([k, l]) => <label key={k} className="block font-medium text-forest">{l}<input type="color" value={draft.theme[k] || '#ffffff'} onChange={(e) => theme(k)(e.target.value)} className="mt-1 h-10 w-full cursor-pointer rounded border border-line" /></label>)}</div>
            <div className="mt-3"><FormField f={{ name: 'font', label: 'Typeface', type: 'select', allowEmpty: true, options: [{ value: 'serif', label: 'Elegant serif' }, { value: 'script', label: 'Romantic italic' }, { value: 'sans', label: 'Modern sans' }] }} value={draft.theme.font ?? ''} onChange={(v) => theme('font')(v || undefined)} /></div>
            <Btn variant="ghost" className="mt-3 !py-1 text-xs" onClick={() => setDraft((d) => ({ ...d, theme: {} }))}>Reset to template colors</Btn></Card>
          <Card title="Gallery">{!can('invitation') ? <p className="text-sm text-forest/65">Gallery uploads come with the Pro plan.</p> : <>
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" disabled={ro} aria-label="Upload gallery photos" onChange={(e) => addPhotos(e.target.files)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-sage file:px-3 file:py-2 file:font-semibold" />
            <ul className="mt-3 grid grid-cols-3 gap-2">{data.media.map((m) => <li key={m.id} className="group relative"><img src={mediaUrl(m.path)} alt="" className="aspect-square w-full rounded-md object-cover" /><button type="button" onClick={() => removePhoto(m)} aria-label="Remove photo" className="absolute right-1 top-1 rounded-full bg-deep/80 px-1.5 text-warm opacity-0 group-hover:opacity-100 focus:opacity-100">×</button></li>)}</ul></>}</Card>
        </div>
        <div className={device === 'mobile' ? 'xl:sticky xl:top-20 xl:self-start' : 'order-first'}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-forest">Live preview</p>
            <div className="flex items-center gap-2">
              <div className="flex rounded-full border border-line bg-warm p-1 text-sm font-semibold">{['mobile', 'desktop'].map((d) => <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`rounded-full px-4 py-1 capitalize ${device === d ? 'bg-forest text-warm' : 'text-forest'}`}>{d}</button>)}</div>
              <Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => setFull(true)}>Full screen</Btn></div></div>
          <InvitationPreview data={preview} mediaUrl={mediaUrl} device={device} url={publicUrl(w.slug).replace(/^https?:\/\//, '')} />
        </div>
      </div>
      {full && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-deep/95" role="dialog" aria-modal="true" aria-label="Full screen invitation preview">
          <div className="flex items-center justify-between gap-3 px-5 py-3 text-warm">
            <p className="text-sm font-semibold">Preview · {device === 'mobile' ? 'Mobile' : 'Desktop (full width, 1440px content)'}</p>
            <div className="flex items-center gap-2">
              <div className="flex rounded-full border border-warm/30 p-1 text-sm font-semibold">{['mobile', 'desktop'].map((d) => <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`rounded-full px-4 py-1 capitalize ${device === d ? 'bg-warm text-deep' : 'text-warm'}`}>{d}</button>)}</div>
              <button type="button" onClick={() => setFull(false)} className="rounded-md border border-warm/40 px-3 py-1.5 text-sm font-semibold hover:bg-warm/10">Close (Esc)</button></div></div>
          <div className="flex-1 overflow-auto px-4 pb-6">
            <div className={device === 'mobile' ? 'mx-auto w-fit' : 'mx-auto w-full'}><InvitationPreview data={preview} mediaUrl={mediaUrl} device={device} url={publicUrl(w.slug).replace(/^https?:\/\//, '')} height="calc(100vh - 8.5rem)" stageWidth={Math.max(1440, window.innerWidth - 32)} /></div></div>
        </div>)}
    </>
  )
}
