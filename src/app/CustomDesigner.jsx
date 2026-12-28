import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import CustomCanvas from '@/components/invitation/CustomCanvas'
import { ANIMS, FONTS, MAX_LAYERS, RATIOS, SHAPES, STARTERS, SWATCHES, newImage, newShape, newText, normalizeDesign, resizeKeepCorner, snapCentre, starterDesign, uid } from '@/lib/customDesign'
import { Btn, useToast } from '@/admin/ui'

const HEX6 = /^#[0-9a-f]{6}$/i
const nowMs = () => Date.now()
const label = (l) => (l.type === 'text' ? (l.text.replace(/\s+/g, ' ').trim().slice(0, 26) || 'Empty text') : l.type === 'image' ? 'Photo' : SHAPES[l.kind])

function Range({ name, value, min, max, step = 1, onChange, unit = '' }) {
  return (
    <label className="block text-xs font-medium text-forest">
      <span className="flex justify-between"><span>{name}</span><span className="tabular-nums text-forest/60">{Math.round(value * 100) / 100}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-forest" />
    </label>
  )
}

function Colour({ name, value, onChange, none = false }) {
  return (
    <div className="text-xs font-medium text-forest">
      <p>{name}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {none && <button type="button" onClick={() => onChange('')} aria-label={`${name}: none`} aria-pressed={value === ''} className={`h-6 rounded-full border px-2 text-[0.65rem] ${value === '' ? 'border-forest bg-sage' : 'border-line'}`}>None</button>}
        {SWATCHES.map((c) => <button key={c} type="button" onClick={() => onChange(c)} aria-label={`${name} ${c}`} aria-pressed={value?.toLowerCase() === c.toLowerCase()} className={`h-6 w-6 rounded-full border ${value?.toLowerCase() === c.toLowerCase() ? 'border-forest ring-2 ring-gold/70' : 'border-black/15'}`} style={{ background: c }} />)}
        <input type="color" aria-label={`${name}: pick any colour`} value={HEX6.test(value ?? '') ? value : '#000000'} onChange={(e) => onChange(e.target.value)} className="h-6 w-8 cursor-pointer rounded border border-line bg-white p-0" />
      </div>
    </div>
  )
}

const Toggle = ({ on, onClick, children, title }) => <button type="button" title={title} aria-pressed={on} onClick={onClick} className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${on ? 'border-forest bg-forest text-warm' : 'border-line bg-white text-forest hover:border-forest/50'}`}>{children}</button>
const Tool = ({ children, ...p }) => <button type="button" {...p} className="rounded-lg border border-line bg-white px-3 py-2 text-left text-sm font-semibold text-forest transition hover:border-forest/50 disabled:opacity-50">{children}</button>
const Section = ({ title, children }) => <div className="space-y-3 border-b border-line/70 px-4 py-4 last:border-0"><p className="text-[0.7rem] font-semibold uppercase tracking-wide text-forest/55">{title}</p>{children}</div>

export default function CustomDesigner({ initial, info, theme, mediaUrl, canUpload, uploadImage, onCancel, onDone }) {
  const toast = useToast()
  const [design, setDesign] = useState(() => normalizeDesign(initial) ?? starterDesign('classic', info, theme))
  const [selectedId, setSelectedId] = useState(null)
  const [tab, setTab] = useState('add')
  const [guides, setGuides] = useState({ v: false, h: false })
  const [busy, setBusy] = useState(false)
  const [hist, setHist] = useState({ p: 0, f: 0 })
  const [area, setArea] = useState({ w: 600, h: 600 })
  const dref = useRef(design)
  const past = useRef([]), future = useRef([])
  const lastKey = useRef(''), lastAt = useRef(0)
  const drag = useRef(null)
  const cardRef = useRef(null), areaRef = useRef(null), textRef = useRef(null)
  const startJson = useRef(JSON.stringify(design))
  useEffect(() => { dref.current = design }, [design])

  const sl = design.layers.find((l) => l.id === selectedId) ?? null
  const sync = () => setHist({ p: past.current.length, f: future.current.length })
  const snapshot = useCallback(() => { past.current.push(dref.current); if (past.current.length > 80) past.current.shift(); future.current = []; setHist({ p: past.current.length, f: 0 }) }, [])
  const commit = (fn, key = '') => {
    const now = nowMs()
    if (!key || key !== lastKey.current || now - lastAt.current > 900) snapshot()
    lastKey.current = key; lastAt.current = now
    setDesign(fn)
  }
  const patch = (id, p, key) => commit((d) => ({ ...d, layers: d.layers.map((l) => (l.id === id ? { ...l, ...p } : l)) }), key ? `${key}:${id}` : '')
  const undo = () => { const prev = past.current.pop(); if (!prev) return; future.current.push(dref.current); setDesign(prev); sync() }
  const redo = () => { const next = future.current.pop(); if (!next) return; past.current.push(dref.current); setDesign(next); sync() }

  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev } }, [])
  useEffect(() => {
    const el = areaRef.current; if (!el) return
    const ro = new ResizeObserver(([e]) => setArea({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el); return () => ro.disconnect()
  }, [])

  // ---- pointer interactions (move / resize / rotate) ----
  useEffect(() => {
    const move = (e) => {
      const d = drag.current; if (!d) return
      const dx = e.clientX - d.sx, dy = e.clientY - d.sy
      if (!d.moved) { if (Math.abs(dx) + Math.abs(dy) < 3) return; d.moved = true; snapshot() }
      const R = d.rect, l = d.l
      const set = (p) => setDesign((s) => ({ ...s, layers: s.layers.map((x) => (x.id === l.id ? { ...x, ...p } : x)) }))
      if (d.mode === 'move') {
        const hPct = l.type === 'text' ? (d.hPx / R.height) * 100 : l.h
        const s = snapCentre(l.x + (dx / R.width) * 100, l.y + (dy / R.height) * 100, l.w, hPct)
        setGuides({ v: s.gx, h: s.gy }); set({ x: s.x, y: s.y })
      } else if (d.mode === 'resize') {
        const a = (l.rot * Math.PI) / 180, lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a)
        const wPx = (l.w / 100) * R.width, hPx = l.type === 'text' ? d.hPx : (l.h / 100) * R.height
        let dw = Math.max(lx, 0.03 * R.width - wPx), dh = ly
        if (l.type !== 'shape' || e.shiftKey) dh = (hPx * (wPx + dw)) / wPx - hPx
        dh = Math.max(dh, 0.01 * R.height - hPx)
        const b = resizeKeepCorner({ x: (l.x / 100) * R.width, y: (l.y / 100) * R.height, w: wPx, h: hPx, rot: l.rot }, dw, dh)
        const out = { x: (b.x / R.width) * 100, y: (b.y / R.height) * 100, w: (b.w / R.width) * 100 }
        if (l.type === 'text') out.size = Math.min(40, Math.max(1, (l.size * b.w) / wPx)); else out.h = (b.h / R.height) * 100
        set(out)
      } else if (d.mode === 'rotate') {
        let ang = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI + 90
        if (ang > 180) ang -= 360
        const snapped = Math.round(ang / 15) * 15
        set({ rot: Math.abs(ang - snapped) < 3 ? snapped : Math.round(ang * 10) / 10 })
      }
    }
    const up = () => { drag.current = null; setGuides({ v: false, h: false }) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [snapshot])

  const begin = (e, l, mode) => {
    const el = e.currentTarget.closest('[data-layer]'), rect = cardRef.current.getBoundingClientRect(), er = el.getBoundingClientRect()
    drag.current = { mode, l, sx: e.clientX, sy: e.clientY, rect, hPx: el.offsetHeight, cx: er.left + er.width / 2, cy: er.top + er.height / 2, moved: false }
  }
  const editor = {
    cardRef, selectedId, guides,
    onBackgroundDown: (e) => { if (!e.target.closest('[data-layer]')) setSelectedId(null) },
    onLayerDown: (e, l) => { if (e.button > 0) return; e.stopPropagation(); setSelectedId(l.id); setTab('edit'); if (!l.locked) begin(e, l, 'move') },
    onHandleDown: (e, l, mode) => { e.stopPropagation(); e.preventDefault(); begin(e, l, mode) },
    onEdit: () => { setTab('edit'); setTimeout(() => textRef.current?.focus(), 30) },
  }

  // ---- actions ----
  const add = (layer) => {
    if (design.layers.length >= MAX_LAYERS) return toast(`A design can hold up to ${MAX_LAYERS} items.`, 'error')
    snapshot(); setDesign((d) => ({ ...d, layers: [...d.layers, layer] })); setSelectedId(layer.id); setTab('edit')
  }
  const remove = (id) => { snapshot(); setDesign((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== id) })); setSelectedId(null) }
  const duplicate = (l) => add({ ...l, id: uid(), x: Math.min(l.x + 3, 95), y: Math.min(l.y + 3, 95), locked: false })
  const reorder = (id, dir) => commit((d) => {
    const i = d.layers.findIndex((l) => l.id === id), j = dir === 'up' ? i + 1 : i - 1
    if (i < 0 || j < 0 || j >= d.layers.length) return d
    const layers = [...d.layers]; [layers[i], layers[j]] = [layers[j], layers[i]]; return { ...d, layers }
  })
  const toFront = (id) => commit((d) => { const l = d.layers.find((x) => x.id === id); return l ? { ...d, layers: [...d.layers.filter((x) => x.id !== id), l] } : d })
  const toBack = (id) => commit((d) => { const l = d.layers.find((x) => x.id === id); return l ? { ...d, layers: [l, ...d.layers.filter((x) => x.id !== id)] } : d })
  const startFrom = (kind) => { if (design.layers.length && !window.confirm('Replace your current design with this starting point?')) return; snapshot(); setDesign(starterDesign(kind, info, theme)); setSelectedId(null) }
  const upload = async (file, then) => {
    if (!file) return
    setBusy(true)
    try { then(await uploadImage(file)) } catch (err) { toast(err.message || 'Upload failed.', 'error') }
    setBusy(false)
  }
  const done = () => onDone(normalizeDesign(design))
  const cancel = () => { if (JSON.stringify(design) === startJson.current || window.confirm('Discard your changes to this design?')) onCancel() }

  const onKeyDown = (e) => {
    const tag = e.target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo() } else if (mod && e.key.toLowerCase() === 'd' && sl) { e.preventDefault(); duplicate(sl) }
    else if (!sl) return
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(sl.id) }
    else if (e.key === 'Escape') setSelectedId(null)
    else if (e.key.startsWith('Arrow') && !sl.locked) { e.preventDefault(); const s = e.shiftKey ? 2 : 0.4; patch(sl.id, { x: sl.x + (e.key === 'ArrowRight' ? s : e.key === 'ArrowLeft' ? -s : 0), y: sl.y + (e.key === 'ArrowDown' ? s : e.key === 'ArrowUp' ? -s : 0) }, 'nudge') }
  }

  const r = RATIOS[design.ratio], pad = 64
  const cardW = Math.max(160, Math.min(area.w - pad, ((area.h - pad) * r.w) / r.h))
  const tabs = useMemo(() => [['add', 'Add'], ['edit', 'Edit'], ['layers', 'Layers'], ['page', 'Card']], [])

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Custom design studio" tabIndex={-1} onKeyDown={onKeyDown} className="fixed inset-0 z-[80] flex flex-col bg-[#E9E4DA] outline-none">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-line bg-warm px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={cancel}>Cancel</Btn>
          <p className="hidden truncate font-display text-lg font-semibold text-forest sm:block">Custom design studio</p>
        </div>
        <div className="flex items-center gap-1.5">
          <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" disabled={!hist.p} onClick={undo} aria-label="Undo">Undo</Btn>
          <Btn variant="ghost" className="!px-3 !py-1.5 text-xs" disabled={!hist.f} onClick={redo} aria-label="Redo">Redo</Btn>
          <Btn className="!px-4 !py-1.5 text-sm" onClick={done}>Done</Btn>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4">
          <div style={{ width: cardW }} className="shadow-[0_18px_50px_-18px_rgba(0,0,0,.45)]"><CustomCanvas design={design} mediaUrl={mediaUrl} editor={editor} /></div>
        </div>
        <aside className="flex h-[46vh] shrink-0 flex-col border-t border-line bg-warm lg:h-auto lg:w-[22rem] lg:border-l lg:border-t-0">
          <div role="tablist" className="grid shrink-0 grid-cols-4 border-b border-line text-sm font-semibold">
            {tabs.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`py-2.5 ${tab === k ? 'border-b-2 border-forest text-forest' : 'text-forest/55 hover:text-forest'}`}>{n}</button>)}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {tab === 'add' && <>
              <Section title="Text">
                <div className="grid grid-cols-2 gap-2">
                  <Tool onClick={() => add(newText({ text: 'Heading', font: 'script', size: 12, y: 30 }))}>Heading</Tool>
                  <Tool onClick={() => add(newText({ text: 'Your text here', font: 'serif', size: 4.6, y: 45 }))}>Text</Tool>
                  <Tool onClick={() => add(newText({ text: info.couple, font: 'script', size: 13, y: 28 }))}>Couple names</Tool>
                  <Tool onClick={() => add(newText({ text: info.date ? starterDate(info) : 'Your date', font: 'sans', size: 3.6, caps: true, ls: 25, weight: 600, y: 62 }))}>Date</Tool>
                  <Tool onClick={() => add(newText({ text: info.venue || 'Venue name', font: 'serif', size: 5, italic: true, y: 70 }))}>Venue</Tool>
                  <Tool onClick={() => add(newText({ text: 'Together with their families', font: 'serif', size: 3.8, italic: true, y: 82 }))}>Tagline</Tool>
                </div>
              </Section>
              <Section title="Photo">
                {canUpload ? <label className={`block cursor-pointer rounded-lg border border-dashed border-forest/40 bg-white px-3 py-4 text-center text-sm font-semibold text-forest hover:border-forest ${busy ? 'pointer-events-none opacity-60' : ''}`}>{busy ? 'Uploading…' : 'Upload a photo'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f, (p) => add(newImage(p))) }} /></label> : <p className="text-xs text-forest/65">Photo uploads come with the Pro plan.</p>}
              </Section>
              <Section title="Shapes">
                <div className="grid grid-cols-3 gap-2">{Object.entries(SHAPES).map(([k, n]) => <Tool key={k} onClick={() => add(newShape(k))}>{n}</Tool>)}</div>
              </Section>
              <Section title="Start from a layout">
                <div className="grid grid-cols-2 gap-2">{Object.entries(STARTERS).map(([k, n]) => <Tool key={k} onClick={() => startFrom(k)}>{n}</Tool>)}</div>
                <p className="text-xs text-forest/60">Tip: drag items on the card, use the corner square to resize and the round dot above to rotate. Pink lines show the centre.</p>
              </Section>
            </>}

            {tab === 'edit' && !sl && <p className="px-4 py-8 text-center text-sm text-forest/65">Select something on the card to edit it, or add a new item from the Add tab.</p>}
            {tab === 'edit' && sl && <>
              {sl.type === 'text' && <Section title="Text">
                <textarea ref={textRef} rows={3} value={sl.text} onChange={(e) => patch(sl.id, { text: e.target.value }, 'text')} className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm" aria-label="Text" />
                <label className="block text-xs font-medium text-forest">Font
                  <select value={sl.font} onChange={(e) => patch(sl.id, { font: e.target.value })} className="mt-1 w-full rounded-md border border-line bg-white px-2 py-2 text-sm" style={{ fontFamily: FONTS[sl.font].css }}>{Object.entries(FONTS).map(([k, f]) => <option key={k} value={k} style={{ fontFamily: f.css }}>{f.label}</option>)}</select>
                </label>
                <Range name="Size" value={sl.size} min={1.5} max={30} step={0.1} onChange={(v) => patch(sl.id, { size: v }, 'size')} />
                <div className="flex flex-wrap gap-1.5">
                  <Toggle on={sl.weight >= 600} onClick={() => patch(sl.id, { weight: sl.weight >= 600 ? 500 : 700 })} title="Bold">Bold</Toggle>
                  <Toggle on={sl.italic} onClick={() => patch(sl.id, { italic: !sl.italic })} title="Italic">Italic</Toggle>
                  <Toggle on={sl.caps} onClick={() => patch(sl.id, { caps: !sl.caps })} title="Capitals">CAPS</Toggle>
                  <Toggle on={sl.shadow} onClick={() => patch(sl.id, { shadow: !sl.shadow })} title="Shadow">Shadow</Toggle>
                </div>
                <div className="flex gap-1.5">{['left', 'center', 'right'].map((a) => <Toggle key={a} on={sl.align === a} onClick={() => patch(sl.id, { align: a })}>{a[0].toUpperCase() + a.slice(1)}</Toggle>)}</div>
                <Range name="Letter spacing" value={sl.ls} min={-2} max={50} onChange={(v) => patch(sl.id, { ls: v }, 'ls')} />
                <Range name="Line height" value={sl.lh} min={0.9} max={2.2} step={0.05} onChange={(v) => patch(sl.id, { lh: v }, 'lh')} />
                <Colour name="Colour" value={sl.color} onChange={(v) => patch(sl.id, { color: v })} />
              </Section>}
              {sl.type === 'shape' && <Section title={SHAPES[sl.kind]}>
                <Colour name="Fill" value={sl.fill} none onChange={(v) => patch(sl.id, { fill: v })} />
                {sl.kind !== 'line' && <><Colour name="Border colour" value={sl.stroke} none onChange={(v) => patch(sl.id, { stroke: v })} /><Range name="Border width" value={sl.sw} min={0} max={3} step={0.05} onChange={(v) => patch(sl.id, { sw: v }, 'sw')} /></>}
                {(sl.kind === 'rect' || sl.kind === 'frame') && <Range name="Rounded corners" value={sl.radius} min={0} max={50} onChange={(v) => patch(sl.id, { radius: v }, 'radius')} unit="%" />}
              </Section>}
              {sl.type === 'image' && <Section title="Photo">
                {canUpload && <label className={`block cursor-pointer rounded-lg border border-dashed border-forest/40 bg-white px-3 py-3 text-center text-sm font-semibold text-forest hover:border-forest ${busy ? 'pointer-events-none opacity-60' : ''}`}>{busy ? 'Uploading…' : sl.src ? 'Replace photo' : 'Choose photo'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f, (p) => patch(sl.id, { src: p })) }} /></label>}
                <div className="flex gap-1.5"><Toggle on={sl.fit === 'cover'} onClick={() => patch(sl.id, { fit: 'cover' })}>Fill</Toggle><Toggle on={sl.fit === 'contain'} onClick={() => patch(sl.id, { fit: 'contain' })}>Fit whole photo</Toggle></div>
                <Range name="Rounded corners" value={sl.radius} min={0} max={50} onChange={(v) => patch(sl.id, { radius: v }, 'radius')} unit="%" />
                <Range name="Border width" value={sl.sw} min={0} max={3} step={0.05} onChange={(v) => patch(sl.id, { sw: v }, 'sw')} />
                {sl.sw > 0 && <Colour name="Border colour" value={sl.stroke} onChange={(v) => patch(sl.id, { stroke: v })} />}
              </Section>}
              <Section title="Position & look">
                <Range name="Left" value={sl.x} min={-20} max={110} step={0.1} onChange={(v) => patch(sl.id, { x: v }, 'x')} unit="%" />
                <Range name="Top" value={sl.y} min={-20} max={110} step={0.1} onChange={(v) => patch(sl.id, { y: v }, 'y')} unit="%" />
                <Range name="Width" value={sl.w} min={2} max={150} step={0.1} onChange={(v) => patch(sl.id, { w: v }, 'w')} unit="%" />
                {sl.type !== 'text' && <Range name="Height" value={sl.h} min={0.2} max={150} step={0.1} onChange={(v) => patch(sl.id, { h: v }, 'h')} unit="%" />}
                <Range name="Rotation" value={sl.rot} min={-180} max={180} onChange={(v) => patch(sl.id, { rot: v }, 'rot')} unit="°" />
                <Range name="Opacity" value={sl.opacity} min={0.05} max={1} step={0.05} onChange={(v) => patch(sl.id, { opacity: v }, 'op')} />
                <label className="block text-xs font-medium text-forest">When guests open it
                  <select value={sl.anim} onChange={(e) => patch(sl.id, { anim: e.target.value })} className="mt-1 w-full rounded-md border border-line bg-white px-2 py-2 text-sm">{Object.entries(ANIMS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                </label>
              </Section>
              <Section title="Arrange">
                <div className="grid grid-cols-2 gap-2">
                  <Tool onClick={() => duplicate(sl)}>Duplicate</Tool>
                  <Tool onClick={() => patch(sl.id, { locked: !sl.locked })}>{sl.locked ? 'Unlock' : 'Lock in place'}</Tool>
                  <Tool onClick={() => toFront(sl.id)}>Bring to front</Tool>
                  <Tool onClick={() => toBack(sl.id)}>Send to back</Tool>
                </div>
                <Btn variant="danger" className="w-full" onClick={() => remove(sl.id)}>Delete</Btn>
              </Section>
            </>}

            {tab === 'layers' && <Section title={`Items (${design.layers.length})`}>
              {design.layers.length === 0 && <p className="text-sm text-forest/65">Nothing on the card yet.</p>}
              <ul className="space-y-1.5">
                {[...design.layers].reverse().map((l) => (
                  <li key={l.id} className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-sm ${l.id === selectedId ? 'border-forest bg-sage/60' : 'border-line bg-white'}`}>
                    <button type="button" className="min-w-0 flex-1 truncate text-left font-medium text-forest" onClick={() => { setSelectedId(l.id); setTab('edit') }}>{l.locked ? '🔒 ' : ''}{label(l)}</button>
                    <button type="button" aria-label="Move up" className="px-1.5 text-forest/70 hover:text-forest" onClick={() => reorder(l.id, 'up')}>▲</button>
                    <button type="button" aria-label="Move down" className="px-1.5 text-forest/70 hover:text-forest" onClick={() => reorder(l.id, 'down')}>▼</button>
                  </li>
                ))}
              </ul>
            </Section>}

            {tab === 'page' && <>
              <Section title="Card shape">
                <select value={design.ratio} onChange={(e) => commit((d) => ({ ...d, ratio: e.target.value }))} className="w-full rounded-md border border-line bg-white px-2 py-2 text-sm" aria-label="Card shape">{Object.entries(RATIOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
              </Section>
              <Section title="Background">
                <Colour name="Colour" value={design.bg.color} onChange={(v) => commit((d) => ({ ...d, bg: { ...d.bg, color: v } }), 'bgc')} />
                {canUpload && <label className={`block cursor-pointer rounded-lg border border-dashed border-forest/40 bg-white px-3 py-3 text-center text-sm font-semibold text-forest hover:border-forest ${busy ? 'pointer-events-none opacity-60' : ''}`}>{busy ? 'Uploading…' : design.bg.image ? 'Replace background photo' : 'Add a background photo'}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; upload(f, (p) => commit((d) => ({ ...d, bg: { ...d.bg, image: p } }))) }} /></label>}
                {design.bg.image && <><Range name="Darken the photo" value={design.bg.overlay} min={0} max={0.85} step={0.05} onChange={(v) => commit((d) => ({ ...d, bg: { ...d.bg, overlay: v } }), 'ov')} /><Btn variant="ghost" className="w-full !py-2 text-xs" onClick={() => commit((d) => ({ ...d, bg: { ...d.bg, image: '' } }))}>Remove background photo</Btn></>}
              </Section>
              <Section title="Start over">
                <Btn variant="danger" className="w-full" onClick={() => { if (window.confirm('Remove everything from this card?')) { snapshot(); setDesign(starterDesign('blank')); setSelectedId(null) } }}>Clear the whole card</Btn>
              </Section>
            </>}
          </div>
        </aside>
      </div>
    </div>,
    document.body,
  )
}

function starterDate(info) { return new Date(`${info.date}T00:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) }
