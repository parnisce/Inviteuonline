import { FONTS, RATIOS } from '@/lib/customDesign'

// Renders a custom design. Used for guests (read-only) and by the designer (editor prop adds selection and handles).
// The card is its own @container, so every size inside is in cqw (percent of the card width) and the design
// scales perfectly from a phone to a desktop.

const HEART = 'M50 88C50 88 6 58 6 30C6 14 18 6 30 6C40 6 47 12 50 19C53 12 60 6 70 6C82 6 94 14 94 30C94 58 50 88 50 88Z'
const ARCH = 'M0 100V50A50 50 0 0 1 100 50V100Z'
const DIAMOND = 'M50 0L100 50L50 100L0 50Z'
const ANIM_CLASS = { fade: 'ea-fade', rise: 'ea-rise', zoom: 'ea-zoomin' }

const resolveSrc = (src, mediaUrl) => {
  if (!src) return ''
  if (/^data:image\//.test(src) || /^blob:/.test(src)) return src
  return mediaUrl ? mediaUrl(src) : ''
}

function Shape({ l }) {
  const fill = l.fill || 'transparent'
  if (['rect', 'circle', 'frame', 'line'].includes(l.kind)) {
    return <div style={{ width: '100%', height: '100%', boxSizing: 'border-box', background: fill, border: l.sw && l.stroke ? `${l.sw}cqw solid ${l.stroke}` : undefined, borderRadius: l.kind === 'circle' ? '50%' : l.kind === 'line' ? 0 : `${l.radius}%` }} />
  }
  const d = l.kind === 'heart' ? HEART : l.kind === 'arch' ? ARCH : DIAMOND
  return (
    <svg viewBox={l.kind === 'heart' ? '0 0 100 90' : '0 0 100 100'} preserveAspectRatio="none" style={{ display: 'block', width: '100%', height: '100%', overflow: 'visible' }} aria-hidden="true">
      <path d={d} fill={fill} stroke={l.sw && l.stroke ? l.stroke : 'none'} vectorEffect="non-scaling-stroke" style={{ strokeWidth: `${l.sw}cqw` }} />
    </svg>
  )
}

function Content({ l, mediaUrl, editing }) {
  if (l.type === 'text') {
    return (
      <div style={{ fontFamily: FONTS[l.font]?.css, fontSize: `${l.size}cqw`, color: l.color, fontWeight: l.weight, fontStyle: l.italic ? 'italic' : 'normal', textAlign: l.align, letterSpacing: `${l.ls / 100}em`, lineHeight: l.lh, textTransform: l.caps ? 'uppercase' : undefined, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', textShadow: l.shadow ? '0 0.2cqw 1.2cqw rgba(0,0,0,.45)' : undefined }}>
        {l.text || (editing ? ' ' : '')}
      </div>
    )
  }
  if (l.type === 'image') {
    const src = resolveSrc(l.src, mediaUrl)
    if (!src) return editing ? <div className="flex h-full w-full items-center justify-center border-2 border-dashed border-black/30 bg-black/5 text-center text-[2.6cqw] font-medium text-black/50" style={{ borderRadius: `${l.radius}%` }}>Add a photo</div> : null
    return <img src={src} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: l.fit, borderRadius: `${l.radius}%`, border: l.sw ? `${l.sw}cqw solid ${l.stroke}` : undefined, boxSizing: 'border-box' }} />
  }
  return <Shape l={l} />
}

export default function CustomCanvas({ design, mediaUrl, anim = false, editor = null, className = '' }) {
  const r = RATIOS[design.ratio] ?? RATIOS['3:4']
  const bgSrc = resolveSrc(design.bg.image, mediaUrl)
  const sel = editor?.selectedId
  return (
    <div ref={editor?.cardRef} className={`@container relative w-full overflow-hidden ${className}`} style={{ aspectRatio: `${r.w} / ${r.h}`, background: design.bg.color, userSelect: editor ? 'none' : undefined }} onPointerDown={editor?.onBackgroundDown}>
      {bgSrc && <img src={bgSrc} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
      {design.bg.overlay > 0 && <div className="absolute inset-0" style={{ background: `rgba(11,38,31,${design.bg.overlay})` }} />}
      {design.layers.map((l, i) => {
        const selected = sel === l.id
        const a = anim && !editor && l.anim !== 'none' ? ANIM_CLASS[l.anim] : ''
        return (
          <div key={l.id} data-layer={l.id} onPointerDown={editor ? (e) => editor.onLayerDown(e, l) : undefined} onDoubleClick={editor && l.type === 'text' ? () => editor.onEdit?.(l) : undefined}
            style={{ position: 'absolute', left: `${l.x}%`, top: `${l.y}%`, width: `${l.w}%`, height: l.type === 'text' ? undefined : `${l.h}%`, transform: l.rot ? `rotate(${l.rot}deg)` : undefined, opacity: l.opacity, zIndex: i + 1, touchAction: editor ? 'none' : undefined, cursor: editor ? (l.locked ? 'default' : 'move') : undefined, pointerEvents: editor && l.locked && !selected ? 'none' : undefined }}>
            <div className={a} style={{ '--d': `${0.12 * i}s`, width: '100%', height: '100%' }}><Content l={l} mediaUrl={mediaUrl} editing={!!editor} /></div>
            {selected && editor && (
              <div className="pointer-events-none absolute -inset-px" style={{ outline: '1.5px solid #2563EB', outlineOffset: 0 }}>
                {!l.locked && <>
                  <span onPointerDown={(e) => editor.onHandleDown(e, l, 'rotate')} className="pointer-events-auto absolute -top-9 left-1/2 -ml-2.5 flex h-5 w-5 cursor-grab items-center justify-center rounded-full border-2 border-blue-600 bg-white" style={{ touchAction: 'none' }} aria-label="Rotate"><span className="h-1.5 w-1.5 rounded-full bg-blue-600" /></span>
                  <span className="absolute -top-4 left-1/2 h-4 w-px bg-blue-600" />
                  <span onPointerDown={(e) => editor.onHandleDown(e, l, 'resize')} className="pointer-events-auto absolute -bottom-2.5 -right-2.5 h-5 w-5 cursor-nwse-resize rounded-sm border-2 border-blue-600 bg-white" style={{ touchAction: 'none' }} aria-label="Resize" />
                </>}
              </div>
            )}
          </div>
        )
      })}
      {editor?.guides?.v && <div className="pointer-events-none absolute inset-y-0 left-1/2 z-[99] w-px bg-fuchsia-500/80" />}
      {editor?.guides?.h && <div className="pointer-events-none absolute inset-x-0 top-1/2 z-[99] h-px bg-fuchsia-500/80" />}
    </div>
  )
}
