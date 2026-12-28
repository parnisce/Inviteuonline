import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { prepareImage } from '@/lib/image'
import { normalizeDesign, starterDesign } from '@/lib/customDesign'
import CustomCanvas from '@/components/invitation/CustomCanvas'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, ErrorBox, FormField, Loading, PageHeader, useToast } from '@/admin/ui'
import InvitationPreview from '@/components/InvitationPreview'
import { styleFor } from '@/components/InvitationView'
import { TemplatePreview } from '@/components/landing/TemplateCard'
import Modal from '@/components/invitation/Modal'
import { TEMPLATE_LIST, coloursOf, familyOf } from '@/data/templates'
import { useWedding } from '../WeddingContext'
import { audioUrl, friendlyDbError, mediaUrl, publicUrl } from '../lib'

const lines = (v) => (Array.isArray(v) ? v.join('\n') : '')
const toArr = (s) => String(s).split('\n').map((x) => x.trim()).filter(Boolean)

const CustomDesigner = lazy(() => import('@/app/CustomDesigner'))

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
  const [uploading, setUploading] = useState('')
  useEffect(() => { // eslint-disable-next-line react-hooks/set-state-in-effect
    if (data && !draft) { const sc = data.site.content ?? {}; const seeded = Array.isArray(sc.events) && sc.events.length ? sc.events : (w.venue || sc.map_url) ? [{ title: 'Ceremony', venue: w.venue ?? '', address: '', time: '', date: '', map_url: sc.map_url ?? '' }] : []; setDraft({ template: data.site.template, theme: data.site.theme ?? {}, content: { headline: '', tagline: '', story: '', map_url: '', dress_code: '', gift_info: '', hero_image: '', hero_overlay: 38, animations: true, monogram_image: '', monogram_text: '', music_url: '', music_title: '', livestream_url: '', livestream_note: '', cover_style: '', schedule_style: '', ...data.site.content, scheduleText: lines(data.site.content?.schedule), entourageText: lines(data.site.content?.entourage), events: seeded, palette: Array.isArray(sc.palette) ? sc.palette : [], faq: Array.isArray(sc.faq) ? sc.faq.filter((x) => x && typeof x === 'object').map((x) => ({ q: String(x.q ?? ''), a: String(x.a ?? '') })) : [] } }) }
  }, [data, draft, w.venue])
  const [tf, setTf] = useState('All')
  const [picking, setPicking] = useState(false)
  const [designing, setDesigning] = useState(false)
  const templates = useMemo(() => (data?.tpl?.length ? data.tpl.map((t) => ({ id: t.slug, name: t.name, premium: t.is_premium, t: styleFor(t.slug) })) : TEMPLATE_LIST.map((t) => ({ id: t.id, name: t.name, premium: false, t }))), [data])
  if (loading || !draft) return error ? <ErrorBox error={error} onRetry={reload} /> : <Loading />
  const set = (k) => (v) => setDraft((d) => ({ ...d, content: { ...d.content, [k]: v } }))
  const isCustom = !!styleFor(draft.template).custom
  const designInfo = { couple: w.couple_name, date: w.wedding_date, venue: w.venue }
  const uploadDesignImage = async (file) => {
    if (file.size > 25 * 1048576) throw new Error('That file is too large (limit 25 MB).')
    const img = await prepareImage(file, { maxEdge: 2000 })
    const path = `${w.id}/custom/${crypto.randomUUID()}-${img.name.replace(/[^\w.-]+/g, '_')}`
    const { error: up } = await supabase.storage.from('wedding-media').upload(path, img.blob, { contentType: img.type })
    if (up) throw new Error(friendlyDbError(up))
    return path
  }
  const theme = (k) => (v) => setDraft((d) => ({ ...d, theme: { ...d.theme, [k]: v } }))
  const HEX = /^#[0-9a-f]{6}$/i
  const trim = (v) => String(v ?? '').trim()
  const content = () => {
    const { scheduleText, entourageText, events: ev, palette: pal, faq: fq, ...rest } = draft.content
    const events = (ev ?? []).map((e) => ({ title: trim(e.title), venue: trim(e.venue), address: trim(e.address), time: trim(e.time), date: trim(e.date), map_url: trim(e.map_url), attire: trim(e.attire).slice(0, 120), note: trim(e.note).slice(0, 240) })).filter((e) => e.venue || e.address || e.title).slice(0, 4)
    const faq = (fq ?? []).map((x) => ({ q: trim(x.q).slice(0, 160), a: trim(x.a).slice(0, 600) })).filter((x) => x.q).slice(0, 8)
    return { ...rest, cover_style: rest.cover_style === 'envelope' || rest.cover_style === 'card' ? rest.cover_style : '', schedule_style: rest.schedule_style === 'card' || rest.schedule_style === 'plain' ? rest.schedule_style : '', livestream_url: trim(rest.livestream_url), livestream_note: trim(rest.livestream_note).slice(0, 240), faq, schedule: toArr(scheduleText), entourage: toArr(entourageText), events, palette: (pal ?? []).filter((h) => HEX.test(h)).slice(0, 6) }
  }
  const events = draft.content.events ?? []
  const setEv = (i, k) => (v) => set('events')(events.map((e, j) => (j === i ? { ...e, [k]: v } : e)))
  const addEv = (title) => events.length < 4 && set('events')([...events, { title, venue: '', address: '', time: '', date: '', map_url: '', attire: '', note: '' }])
  const rmEv = (i) => set('events')(events.filter((_, j) => j !== i))
  const faqs = draft.content.faq ?? []
  const setFaq = (i, k) => (v) => set('faq')(faqs.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const palette = draft.content.palette ?? []
  const setColor = (i, v) => set('palette')(palette.map((h, j) => (j === i ? v : h)))
  const ASSETS = { hero_image: 'wedding-media', monogram_image: 'wedding-media', music_url: 'wedding-audio' }
  const saved = (k) => data.site.content?.[k] || ''
  const dropFile = (k, p) => { if (p) supabase.storage.from(ASSETS[k]).remove([p]) }
  /** Upload one file for a content field; an unsaved earlier upload for the same field is deleted. */
  const setAsset = async (k, file, { folder, types, maxMb, label }) => {
    if (!file) return
    const isMusic = folder === 'music'
    if (file.size > (isMusic ? maxMb : 25) * 1048576) { toast(`${label}: that file is too large (limit ${isMusic ? maxMb : 25} MB).`, 'error'); return }
    if (isMusic && !types.test(file.type)) { toast(`${label}: use an MP3, M4A, AAC, OGG or WAV file under ${maxMb} MB.`, 'error'); return }
    setUploading(k)
    let body = file, type = file.type, name = file.name
    if (!isMusic) {
      try { ({ blob: body, type, name } = await prepareImage(file, { maxEdge: k === 'monogram_image' ? 800 : 2400, keepAlpha: k === 'monogram_image' })) } catch (err) { setUploading(''); toast(`${label}: ${err.message}`, 'error'); return }
    }
    const path = `${w.id}/${folder}/${crypto.randomUUID()}-${name.replace(/[^\w.-]+/g, '_')}`
    const { error: up } = await supabase.storage.from(ASSETS[k]).upload(path, body, { contentType: type })
    setUploading('')
    if (up) { toast(`${label}: ${friendlyDbError(up)}`, 'error'); return }
    const prev = draft.content[k]
    if (prev && prev !== saved(k)) dropFile(k, prev)
    set(k)(path); toast(`${label} added — press Update invitation to keep it.`)
  }
  const clearAsset = (k) => { const prev = draft.content[k]; if (prev && prev !== saved(k)) dropFile(k, prev); set(k)('') }
  const afterSave = () => { Object.keys(ASSETS).forEach((k) => { if (saved(k) && saved(k) !== draft.content[k]) dropFile(k, saved(k)) }) }
  const IMG = /^image\//
  const AUDIO = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|ogg|wav|x-wav|webm)$/
  const setHero = (f) => setAsset('hero_image', f, { folder: 'hero', types: IMG, maxMb: 8, label: 'Hero photo' })
  const clearHero = () => clearAsset('hero_image')
  const heroBusy = uploading === 'hero_image'
    const save = async () => {
    setBusy(true)
    const { error: e } = await supabase.from('wedding_websites').update({ template: draft.template, theme: draft.theme, content: content() }).eq('wedding_id', w.id)
    setBusy(false); if (e) toast(friendlyDbError(e), 'error'); else { toast('Invitation updated.'); afterSave(); reload() }
  }
  const publish = async (v) => {
    setBusy(true)
    const { error: e } = await supabase.from('wedding_websites').update({ is_published: v, template: draft.template, theme: draft.theme, content: content() }).eq('wedding_id', w.id)
    setBusy(false); if (e) toast(friendlyDbError(e), 'error'); else { toast(v ? 'Published — your invitation is live.' : 'Unpublished.'); afterSave(); reload() }
  }
  const addPhotos = async (files) => {
    for (const file of Array.from(files).slice(0, 12)) {
      if (file.size > 25 * 1048576) { toast(`${file.name}: that file is too large (limit 25 MB).`, 'error'); continue }
      let img
      try { img = await prepareImage(file) } catch (err) { toast(`${file.name}: ${err.message}`, 'error'); continue }
      const path = `${w.id}/gallery/${crypto.randomUUID()}-${img.name.replace(/[^\w.-]+/g, '_')}`
      const { error: up } = await supabase.storage.from('wedding-media').upload(path, img.blob, { contentType: img.type })
      if (up) { toast(`${file.name}: ${friendlyDbError(up)}`, 'error'); continue }
      const { error: ins } = await supabase.from('wedding_media').insert({ wedding_id: w.id, path, kind: 'gallery' })
      if (ins) toast(friendlyDbError(ins), 'error')
    }
    reload()
  }
  const removePhoto = async (m) => { await supabase.storage.from('wedding-media').remove([m.path]); const { error: e } = await supabase.from('wedding_media').delete().eq('id', m.id); if (e) toast(friendlyDbError(e), 'error'); reload() }
  const pub = data.site.is_published
  const preview = { couple_name: w.couple_name, wedding_date: w.wedding_date, venue: w.venue, slug: w.slug, template: draft.template, theme: draft.theme, content: { ...content() }, rsvp_open: data.site.rsvp_enabled, rsvp_deadline: data.site.rsvp_deadline, gallery: data.media.map((m) => m.path) }
  const ro = !writable
  return (
    <>
      <PageHeader title="Digital Invitation" subtitle={<>Design your wedding website. Public link: <a className="underline" href={publicUrl(w.slug)} target="_blank" rel="noopener noreferrer">{publicUrl(w.slug).replace(/^https?:\/\//, '')}</a></>}
        actions={<><Badge tone={pub ? 'green' : 'gray'}>{pub ? 'Published' : 'Draft'}</Badge><Btn variant="ghost" disabled={busy || ro} onClick={save}>{busy ? 'Updating…' : 'Update invitation'}</Btn>{pub ? <Btn variant="ghost" disabled={busy || ro} onClick={() => publish(false)}>Unpublish</Btn> : <Btn disabled={busy || ro} onClick={() => publish(true)}>Save &amp; publish</Btn>}</>} />
      {!can('invitation') && writable && <p className="mb-4 rounded-md border border-gold/50 bg-gold/15 px-4 py-3 text-sm text-forest">Publishing digital invitations is part of the Pro and Premium plans. You can design now; publish after upgrading.</p>}
      <div className={`grid gap-6 ${device === 'mobile' ? 'xl:grid-cols-[minmax(0,26rem)_1fr]' : ''}`}>
        <div className={device === 'mobile' ? 'space-y-4' : 'grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3'}>
          <Card title="Template">
            {(() => {
              const cur = styleFor(draft.template), name = templates.find((t) => t.id === draft.template)?.name ?? cur.name, cols = coloursOf(draft.template)
              const custom = Object.keys(draft.theme ?? {}).length > 0
              return (<>
                <div className="flex items-center gap-4">
                  <div className="pointer-events-none w-24 shrink-0"><TemplatePreview t={cur} theme={draft.theme} /></div>
                  <div className="min-w-0">
                    <p className="font-display text-xl font-semibold text-forest">{name}</p>
                    <p className="mt-0.5 text-xs text-forest/65">{cur.blurb}</p>
                    <Btn variant="ghost" className="mt-3" disabled={ro} onClick={() => setPicking(true)}>Change template</Btn>
                  </div>
                </div>
                {cols.length > 1 && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-forest/60">Colour</p>
                    <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Colour options for this design">
                      {cols.map((c) => { const on = draft.template === c.id && !custom; return (
                        <button key={c.id} type="button" disabled={ro} title={c.colour} aria-label={`${c.colour} colour`} aria-pressed={on} onClick={() => setDraft((d) => ({ ...d, template: c.id, theme: {} }))} className={`relative h-9 w-9 overflow-hidden rounded-full border-2 transition ${on ? 'border-forest ring-2 ring-gold/60' : 'border-line hover:border-forest/50'} disabled:opacity-50`} style={{ background: `linear-gradient(135deg, ${c.bg} 50%, ${c.accent} 50%)` }} />) })}
                    </div>
                  </div>)}
              </>)
            })()}
            <Modal open={picking} onClose={() => setPicking(false)} size="xl" kicker="Design" title="Choose your template" accent="#C5A15B">
              <div className="mt-4 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Filter templates by style">{['All', ...new Set(templates.map((t) => t.t.style).filter(Boolean))].map((st) => <button key={st} type="button" aria-pressed={tf === st} onClick={() => setTf(st)} className={`rounded-full border px-3 py-1 text-xs font-medium transition ${tf === st ? 'border-forest bg-forest text-warm' : 'border-line text-forest hover:border-forest'}`}>{st}</button>)}</div>
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{templates.filter((t) => tf === 'All' || t.t.style === tf).map((t) => { const locked = t.premium && !can('premium_templates'); const sel = familyOf(draft.template) === familyOf(t.id); return (
                <button key={t.id} type="button" disabled={locked || ro} aria-pressed={sel} onClick={() => { setDraft((d) => ({ ...d, template: familyOf(d.template) === familyOf(t.id) ? d.template : t.id, theme: familyOf(d.template) === familyOf(t.id) ? d.theme : {} })); setPicking(false); if (t.id === 'custom') setDesigning(true) }} className={`rounded-xl border-2 p-1.5 text-left text-sm font-semibold transition disabled:opacity-50 ${sel ? 'border-forest bg-sage/60' : 'border-transparent hover:border-line'}`}>
                  <div className="pointer-events-none"><TemplatePreview t={t.t} /></div>
                  <span className="mt-1.5 block px-1">{t.name}{sel && <span className="ml-1 text-[0.65rem] font-normal text-forest/60">· current</span>}{locked && <span className="block text-[0.65rem] font-normal text-forest/60">Premium plan</span>}</span></button>) })}</div>
            </Modal></Card>
          {isCustom && <Card title="Custom design"><div className="flex items-center gap-4">
            <div className="pointer-events-none w-24 shrink-0 overflow-hidden rounded-lg border border-line"><CustomCanvas design={normalizeDesign(draft.content.custom_design) ?? starterDesign('classic', designInfo, styleFor(draft.template))} mediaUrl={mediaUrl} /></div>
            <div className="min-w-0"><p className="text-xs text-forest/70">Lay out your own card: add text, photos and shapes, then drag, resize and rotate them. Your design appears at the top of the invitation.</p>
              <Btn className="mt-3" disabled={ro} onClick={() => setDesigning(true)}>{draft.content.custom_design ? 'Edit design' : 'Open the designer'}</Btn></div>
          </div></Card>}
          <Card title="Hero photo & motion"><div className="space-y-3">
            {!isCustom && <><p className="text-xs text-forest/70">{styleFor(draft.template).polaroid ? 'Your photo appears as a taped polaroid under your names. Portrait photos work best (JPG, PNG or WebP, up to 8 MB).' : styleFor(draft.template).arch ? 'Your photo appears in an arched window with a gold border under your names. Portrait photos work best (JPG, PNG or WebP, up to 8 MB).' : 'Your photo becomes the full-width background of the top of your invitation. Landscape photos work best (JPG, PNG or WebP, up to 8 MB).'}</p>
            {draft.content.hero_image ? <div className="relative overflow-hidden rounded-lg border border-line"><img src={mediaUrl(draft.content.hero_image)} alt="Your hero photo" className="aspect-[16/9] w-full object-cover" /><div className="absolute inset-0" style={{ background: `rgba(11,38,31,${(draft.content.hero_overlay ?? 38) / 100})` }} /></div> : <div className="flex aspect-[16/9] items-center justify-center rounded-lg border border-dashed border-line bg-ivory text-xs text-forest/60">Using the {styleFor(draft.template).name} artwork — upload a photo to replace it</div>}
            {!can('invitation') ? <p className="text-sm text-forest/65">Photo uploads come with the Pro plan.</p> : <div className="flex flex-wrap items-center gap-2">
              <label className={`inline-flex cursor-pointer items-center rounded-md bg-forest px-3 py-2 text-sm font-semibold text-warm hover:bg-deep ${ro || heroBusy ? 'pointer-events-none opacity-60' : ''}`}>{heroBusy ? 'Uploading…' : draft.content.hero_image ? 'Replace photo' : 'Upload photo'}<input type="file" accept="image/*" className="sr-only" disabled={ro || heroBusy} aria-label="Upload hero photo" onChange={(e) => { setHero(e.target.files?.[0]); e.target.value = '' }} /></label>
              {draft.content.hero_image && <Btn variant="ghost" className="!py-2 text-xs" disabled={ro} onClick={clearHero}>Remove photo</Btn>}</div>}
            {draft.content.hero_image && !styleFor(draft.template).polaroid && !styleFor(draft.template).arch && <label className="block text-xs font-medium text-forest">Photo darkness: {draft.content.hero_overlay ?? 38}%<input type="range" min="0" max="80" step="2" value={draft.content.hero_overlay ?? 38} onChange={(e) => set('hero_overlay')(Number(e.target.value))} className="mt-1 w-full accent-forest" /></label>}</>}
            <label className="flex items-center gap-2 text-sm font-medium text-forest"><input type="checkbox" checked={draft.content.animations !== false} onChange={(e) => set('animations')(e.target.checked)} className="h-4 w-4 accent-forest" />Animate my invitation (entrance, scroll and photo motion)</label>
            <label className="flex items-center gap-2 text-sm font-medium text-forest"><input type="checkbox" checked={draft.content.cover ?? !!styleFor(draft.template).cover} onChange={(e) => set('cover')(e.target.checked)} className="h-4 w-4 accent-forest" />Opening cover — guests tap “Open” first</label>
            {(draft.content.cover ?? !!styleFor(draft.template).cover) && <label className="block text-sm font-medium text-forest">Opening style<select value={draft.content.cover_style || (styleFor(draft.template).cover === 'envelope' ? 'envelope' : 'card')} onChange={(e) => set('cover_style')(e.target.value)} disabled={ro} className="mt-1 w-full rounded-md border border-line bg-warm px-3 py-2 text-sm"><option value="card">Invitation card with an Open button</option><option value="envelope">Sealed envelope — tap the wax seal</option></select></label>}
            <label className="flex items-center gap-2 text-sm font-medium text-forest"><input type="checkbox" checked={draft.content.countdown !== false} onChange={(e) => set('countdown')(e.target.checked)} className="h-4 w-4 accent-forest" />Show a countdown to the wedding day</label></div></Card>
          <Card title="Monogram logo"><div className="space-y-3">
            <p className="text-xs text-forest/70">Shown at the very top of your invitation. Upload your own logo (a PNG with a transparent background looks best), or type your initials.</p>
            {draft.content.monogram_image ? <div className="flex items-center gap-3 rounded-lg border border-line bg-ivory p-3"><img src={mediaUrl(draft.content.monogram_image)} alt="Your monogram" className="h-20 w-auto max-w-[10rem] object-contain" /><Btn variant="ghost" className="!py-1.5 text-xs" disabled={ro} onClick={() => clearAsset('monogram_image')}>Remove</Btn></div> : null}
            {!can('invitation') ? <p className="text-sm text-forest/65">Logo uploads come with the Pro plan.</p> : <label className={`inline-flex cursor-pointer items-center rounded-md bg-forest px-3 py-2 text-sm font-semibold text-warm hover:bg-deep ${ro || uploading === 'monogram_image' ? 'pointer-events-none opacity-60' : ''}`}>{uploading === 'monogram_image' ? 'Uploading…' : draft.content.monogram_image ? 'Replace logo' : 'Upload logo'}<input type="file" accept="image/*" className="sr-only" disabled={ro || uploading === 'monogram_image'} aria-label="Upload monogram logo" onChange={(e) => { setAsset('monogram_image', e.target.files?.[0], { folder: 'monogram', types: IMG, maxMb: 2, label: 'Monogram logo' }); e.target.value = '' }} /></label>}
            <FormField f={{ name: 'monotext', label: 'Or type your initials (up to 5 letters)', help: 'e.g. C & A. Used when no logo is uploaded.' }} value={draft.content.monogram_text} onChange={(v) => set('monogram_text')(String(v).slice(0, 5))} /></div></Card>
          <Card title="Background music"><div className="space-y-3">
            <p className="text-xs text-forest/70">Play your song while guests view the invitation. Browsers only allow sound after a tap, so a music button appears (and music starts when guests tap <b>Open</b> if you use the opening cover). Only upload music you have the right to use.</p>
            {draft.content.music_url && <div className="space-y-2 rounded-lg border border-line bg-ivory p-3"><audio controls preload="none" src={audioUrl(draft.content.music_url)} className="w-full" aria-label="Preview your song" /><Btn variant="ghost" className="!py-1.5 text-xs" disabled={ro} onClick={() => { clearAsset('music_url'); set('music_title')('') }}>Remove song</Btn></div>}
            {!can('invitation') ? <p className="text-sm text-forest/65">Background music comes with the Pro plan.</p> : <label className={`inline-flex cursor-pointer items-center rounded-md bg-forest px-3 py-2 text-sm font-semibold text-warm hover:bg-deep ${ro || uploading === 'music_url' ? 'pointer-events-none opacity-60' : ''}`}>{uploading === 'music_url' ? 'Uploading…' : draft.content.music_url ? 'Replace song' : 'Upload song'}<input type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/wav,audio/webm,.mp3,.m4a,.aac,.ogg,.wav" className="sr-only" disabled={ro || uploading === 'music_url'} aria-label="Upload background song" onChange={(e) => { setAsset('music_url', e.target.files?.[0], { folder: 'music', types: AUDIO, maxMb: 15, label: 'Song' }); e.target.value = '' }} /></label>}
            {draft.content.music_url && <FormField f={{ name: 'mtitle', label: 'Song title (shown on the music button)' }} value={draft.content.music_title} onChange={(v) => set('music_title')(String(v).slice(0, 80))} />}</div></Card>
          <Card title="Wording"><div className="space-y-3">
            <FormField f={{ name: 'headline', label: 'Headline (default: couple names)' }} value={draft.content.headline} onChange={set('headline')} />
            <FormField f={{ name: 'tagline', label: 'Small heading above names', help: 'e.g. “Together with their families”' }} value={draft.content.tagline} onChange={set('tagline')} />
            <FormField f={{ name: 'story', label: 'Our story', type: 'textarea', rows: 4 }} value={draft.content.story} onChange={set('story')} /></div></Card>
          <Card title="Venues & maps"><div className="space-y-4">
            <p className="text-xs text-forest/70">Add your ceremony and reception venues. Guests see each one with its time and date, an embedded Google map and a “Get directions” button.</p>
            {events.map((ev, i) => <div key={i} className="space-y-3 rounded-lg border border-line bg-ivory p-3">
              <div className="flex items-center justify-between"><p className="text-sm font-semibold text-forest">Venue {i + 1}</p><Btn variant="ghost" className="!py-1 text-xs" disabled={ro} onClick={() => rmEv(i)}>Remove</Btn></div>
              <FormField f={{ name: `ev${i}-title`, label: 'Heading', help: 'e.g. Ceremony, Reception' }} value={ev.title} onChange={setEv(i, 'title')} />
              <FormField f={{ name: `ev${i}-venue`, label: 'Venue name' }} value={ev.venue} onChange={setEv(i, 'venue')} />
              <FormField f={{ name: `ev${i}-address`, label: 'Address / city', help: 'Used to place the map pin.' }} value={ev.address} onChange={setEv(i, 'address')} />
              <div className="grid grid-cols-2 gap-3">
                <FormField f={{ name: `ev${i}-time`, label: 'Time', type: 'time' }} value={ev.time} onChange={setEv(i, 'time')} />
                <FormField f={{ name: `ev${i}-date`, label: 'Date', type: 'date', help: 'Blank = wedding date.' }} value={ev.date} onChange={setEv(i, 'date')} />
              </div>
              <FormField f={{ name: `ev${i}-attire`, label: 'Attire (optional)', help: 'e.g. Beach formal · light linens welcome' }} value={ev.attire} onChange={setEv(i, 'attire')} />
              <FormField f={{ name: `ev${i}-note`, label: 'Short note (optional)', help: 'e.g. Barefoot vows as the sun goes down.' }} value={ev.note} onChange={setEv(i, 'note')} />
              <FormField f={{ name: `ev${i}-map`, label: 'Map link (optional)', help: 'Paste a Google Maps link to use for “Get directions”.' }} value={ev.map_url} onChange={setEv(i, 'map_url')} />
            </div>)}
            {events.length === 0 && <p className="rounded-lg border border-dashed border-line bg-ivory p-3 text-xs text-forest/60">No venues yet — add one below.</p>}
            {events.length < 4 && !ro && <div className="flex flex-wrap gap-2"><Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => addEv('Ceremony')}>+ Add ceremony</Btn><Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => addEv('Reception')}>+ Add reception</Btn><Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => addEv('')}>+ Other venue</Btn></div>}</div></Card>
          <Card title="Dress code & palette"><div className="space-y-3">
            <FormField f={{ name: 'dress', label: 'Dress code', help: 'e.g. Formal attire' }} value={draft.content.dress_code} onChange={set('dress_code')} />
            <div><p className="text-sm font-medium text-forest">Color palette (up to 6)</p>
              <ul className="mt-2 flex flex-wrap items-center gap-3">{palette.map((h, i) => <li key={i} className="group relative">
                <span className="block h-12 w-12 overflow-hidden rounded-full border border-line"><input type="color" value={HEX.test(h) ? h : '#C5A15B'} disabled={ro} onChange={(e) => setColor(i, e.target.value)} aria-label={`Palette color ${i + 1}`} className="-m-2 h-16 w-16 cursor-pointer border-0 bg-transparent p-0" /></span>
                {!ro && <button type="button" onClick={() => set('palette')(palette.filter((_, j) => j !== i))} aria-label={`Remove palette color ${i + 1}`} className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-deep text-xs text-warm opacity-0 group-hover:opacity-100 focus:opacity-100">×</button>}</li>)}
                {palette.length < 6 && !ro && <li><button type="button" onClick={() => set('palette')([...palette, '#C5A15B'])} aria-label="Add a palette color" className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-dashed border-line text-xl text-forest/60 hover:border-forest hover:text-forest">+</button></li>}</ul>
              <p className="mt-1 text-xs text-forest/55">Guests see these as round swatches under the dress code.</p></div></div></Card>
          <Card title="Timeline, entourage & gifts"><div className="space-y-3">
            <label className="block text-sm font-medium text-forest">Schedule style<select value={draft.content.schedule_style || (styleFor(draft.template).scheduleCard ? 'card' : 'plain')} onChange={(e) => set('schedule_style')(e.target.value)} disabled={ro} className="mt-1 w-full rounded-md border border-line bg-warm px-3 py-2 text-sm"><option value="plain">Simple timeline</option><option value="card">Deep card with icons and peonies</option></select></label>
            <FormField f={{ name: 'sched', label: 'Wedding day timeline — one per line', type: 'textarea', rows: 5, help: 'Format: 3:00 PM | Ceremony. Shown as a vertical timeline.' }} value={draft.content.scheduleText} onChange={set('scheduleText')} />
            <FormField f={{ name: 'ent', label: 'Entourage — one per line', type: 'textarea', rows: 4, help: 'e.g. Maid of Honor: Jane Doe' }} value={draft.content.entourageText} onChange={set('entourageText')} />
            <FormField f={{ name: 'gift', label: 'Gift information', type: 'textarea', rows: 3 }} value={draft.content.gift_info} onChange={set('gift_info')} /></div></Card>
          <Card title="Q&A & live stream"><div className="space-y-4">
            <p className="text-xs text-forest/70">Answer the questions guests always ask (parking, kids, arrival time). Up to 8, shown as an open-and-close list.</p>
            {faqs.map((x, i) => <div key={i} className="space-y-2 rounded-lg border border-line bg-ivory p-3">
              <div className="flex items-center justify-between"><p className="text-sm font-semibold text-forest">Question {i + 1}</p><Btn variant="ghost" className="!py-1 text-xs" disabled={ro} onClick={() => set('faq')(faqs.filter((_, j) => j !== i))}>Remove</Btn></div>
              <FormField f={{ name: `faq${i}-q`, label: 'Question' }} value={x.q} onChange={setFaq(i, 'q')} />
              <FormField f={{ name: `faq${i}-a`, label: 'Answer', type: 'textarea', rows: 2 }} value={x.a} onChange={setFaq(i, 'a')} /></div>)}
            {faqs.length < 8 && !ro && <Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => set('faq')([...faqs, { q: '', a: '' }])}>+ Add a question</Btn>}
            <FormField f={{ name: 'live', label: 'Live stream link (optional)', help: 'A YouTube, Facebook or Zoom link for guests who cannot attend. Adds a “Watch live” button.' }} value={draft.content.livestream_url} onChange={set('livestream_url')} />
            <FormField f={{ name: 'livenote', label: 'Live stream note (optional)', help: 'e.g. The ceremony streams live at 3 PM local time.' }} value={draft.content.livestream_note} onChange={set('livestream_note')} /></div></Card>
          <Card title="Colors & typography"><div className="grid grid-cols-3 gap-3 text-xs">{[['bg', 'Background'], ['ink', 'Text'], ['accent', 'Accent']].map(([k, l]) => <label key={k} className="block font-medium text-forest">{l}<input type="color" value={draft.theme[k] || '#ffffff'} onChange={(e) => theme(k)(e.target.value)} className="mt-1 h-10 w-full cursor-pointer rounded border border-line" /></label>)}</div>
            <div className="mt-3"><FormField f={{ name: 'font', label: 'Typeface', type: 'select', allowEmpty: true, options: [{ value: 'serif', label: 'Elegant serif' }, { value: 'script', label: 'Romantic italic' }, { value: 'calligraphy', label: 'Calligraphy script' }, { value: 'sans', label: 'Modern sans' }] }} value={draft.theme.font ?? ''} onChange={(v) => theme('font')(v || undefined)} /></div>
            <Btn variant="ghost" className="mt-3 !py-1 text-xs" onClick={() => setDraft((d) => ({ ...d, theme: {} }))}>Reset to template colors</Btn></Card>
          <Card title="Gallery">{!can('invitation') ? <p className="text-sm text-forest/65">Gallery uploads come with the Pro plan.</p> : <>
            <input type="file" multiple accept="image/*" disabled={ro} aria-label="Upload gallery photos" onChange={(e) => addPhotos(e.target.files)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-sage file:px-3 file:py-2 file:font-semibold" />
            <ul className="mt-3 grid grid-cols-3 gap-2">{data.media.map((m) => <li key={m.id} className="group relative"><img src={mediaUrl(m.path)} alt="" className="aspect-square w-full rounded-md object-cover" /><button type="button" onClick={() => removePhoto(m)} aria-label="Remove photo" className="absolute right-1 top-1 rounded-full bg-deep/80 px-1.5 text-warm opacity-0 group-hover:opacity-100 focus:opacity-100">×</button></li>)}</ul></>}</Card>
        </div>
        <div className={device === 'mobile' ? 'xl:sticky xl:top-20 xl:self-start' : 'order-first'}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-forest">Live preview</p>
            <div className="flex items-center gap-2">
              <div className="flex rounded-full border border-line bg-warm p-1 text-sm font-semibold">{['mobile', 'desktop'].map((d) => <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`rounded-full px-4 py-1 capitalize ${device === d ? 'bg-forest text-warm' : 'text-forest'}`}>{d}</button>)}</div>
              <Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => setFull(true)}>Full screen</Btn></div></div>
          <InvitationPreview data={preview} mediaUrl={mediaUrl} audioUrl={audioUrl} device={device} url={publicUrl(w.slug).replace(/^https?:\/\//, '')} />
        </div>
      </div>
      <div className="pointer-events-none sticky bottom-4 z-30 mt-6 flex justify-end">
        <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-line bg-warm/95 p-1.5 pl-5 shadow-[0_14px_34px_-12px_rgba(16,47,38,.45)] backdrop-blur">
          <span className="hidden text-sm text-forest/70 sm:inline">{pub ? 'Changes go live when you update.' : 'Your changes are saved as a draft.'}</span>
          <Btn disabled={busy || ro} onClick={save} className="rounded-full">{busy ? 'Updating…' : 'Update invitation'}</Btn>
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
            <div className={device === 'mobile' ? 'mx-auto w-fit' : 'mx-auto w-full'}><InvitationPreview data={preview} mediaUrl={mediaUrl} audioUrl={audioUrl} device={device} url={publicUrl(w.slug).replace(/^https?:\/\//, '')} height="calc(100vh - 8.5rem)" stageWidth={Math.max(1440, window.innerWidth - 32)} /></div></div>
        </div>)}
      {designing && <Suspense fallback={null}><CustomDesigner initial={draft.content.custom_design} info={designInfo} theme={styleFor(draft.template)} mediaUrl={mediaUrl} canUpload={can('invitation') && !ro} uploadImage={uploadDesignImage} onCancel={() => setDesigning(false)} onDone={(d) => { set('custom_design')(d); setDesigning(false); toast('Design added. Press Update invitation to keep it.') }} /></Suspense>}
    </>
  )
}
