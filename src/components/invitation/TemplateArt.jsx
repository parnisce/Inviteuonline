import { useId } from 'react'

// Illustrated artwork for the invitation templates. Everything is SVG/CSS (no image files) and recolored from the
// template or the couple's custom colors. Decorations are anchored to the corners of the hero and sized with
// container-query units (cqw), so they scale with the invitation instead of the screen.
// The parent must be `relative isolate overflow-hidden` inside an `@container`.

const useUid = () => useId().replace(/:/g, '')
const cls = (...a) => a.filter(Boolean).join(' ')
const GREENS = ['#6F9468', '#86AB7C', '#9BBB91', '#587F57']

/** A painted leaf with a midrib. */
const Leaf = ({ x, y, r = 0, s = 1, fill, rib = 'rgba(255,255,255,.45)', op = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity={op}>
    <path d="M0 0C14-22 48-30 76-16C58 8 22 14 0 0Z" fill={fill} />
    <path d="M2 0C24-6 50-10 72-15" stroke={rib} strokeWidth="1.2" fill="none" />
  </g>
)

/** A watercolor peony: three rings of petals with a golden heart. */
function Peony({ x, y, r, g, tone = '#F4BFC0' }) {
  const petal = (i, n, k, off, rr) => <path key={`${k}${i}`} transform={`rotate(${(i * 360) / n + off})`} d={`M0 0C${-0.62 * rr} ${-0.3 * rr} ${-0.55 * rr} ${-0.98 * rr} 0 ${-rr}C${0.55 * rr} ${-0.98 * rr} ${0.62 * rr} ${-0.3 * rr} 0 0Z`} fill={`url(#${g})`} stroke="#D98E92" strokeOpacity=".35" strokeWidth="1" />
  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 9 }, (_, i) => petal(i, 9, 'a', 0, r))}
      {Array.from({ length: 8 }, (_, i) => petal(i, 8, 'b', 20, r * 0.74))}
      {Array.from({ length: 6 }, (_, i) => petal(i, 6, 'c', 8, r * 0.48))}
      <circle r={r * 0.13} fill="#E9C46A" />
      {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={Math.cos(i) * r * 0.2} cy={Math.sin(i * 1.7) * r * 0.2} r={r * 0.022} fill="#B7791F" />)}
      <ellipse cx={-r * 0.25} cy={-r * 0.45} rx={r * 0.12} ry={r * 0.2} fill="#fff" fillOpacity=".25" transform="rotate(-30)" />
      <defs><radialGradient id={g} cx=".5" cy="1" r="1"><stop offset="0" stopColor="#E88F98" /><stop offset=".55" stopColor={tone} /><stop offset="1" stopColor="#FCE6E4" /></radialGradient></defs>
    </g>
  )
}

function FloralCorner({ className }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 320 320" className={className} aria-hidden="true">
      {[[40, 70, 30, 1.1], [60, 20, -10, 1.0], [10, 150, 70, 1.0], [130, 10, 8, 0.9], [20, 230, 95, 0.9], [200, 20, 14, 0.8]].map(([lx, ly, lr, ls], i) => <Leaf key={i} x={lx} y={ly + 30} r={lr} s={ls} fill={GREENS[i % 4]} />)}
      <Peony x={112} y={118} r={88} g={`${g}a`} />
      <Peony x={226} y={58} r={54} g={`${g}b`} tone="#F7CBC9" />
      <Peony x={48} y={236} r={42} g={`${g}c`} tone="#F2B5B8" />
      {[[150, 190, 60, 0.8], [20, 130, 100, 0.8], [250, 120, 20, 0.7]].map(([lx, ly, lr, ls], i) => <Leaf key={`f${i}`} x={lx} y={ly} r={lr} s={ls} fill={GREENS[(i + 1) % 4]} />)}
    </svg>
  )
}

function SwooshTL({ className, bg, green, gold }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <defs><linearGradient id={g} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={green} /><stop offset="1" stopColor="#0A2A20" /></linearGradient></defs>
      <path d="M0 0H350C262 36 190 118 140 214C98 292 46 336 0 352Z" fill={`url(#${g})`} />
      <path d="M350 0C262 36 190 118 140 214C98 292 46 336 0 352" fill="none" stroke={gold} strokeWidth="2.2" opacity=".9" transform="translate(26 0)" />
      <path d="M0 300C60 280 110 230 150 160C190 90 250 30 330 0" fill="none" stroke={bg} strokeOpacity=".28" strokeWidth="1.4" />
    </svg>
  )
}
function SwooshBR({ className, green, sage, gold }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <defs><linearGradient id={g} x1="1" y1="1" x2="0" y2="0"><stop offset="0" stopColor={green} /><stop offset="1" stopColor="#0A2A20" /></linearGradient></defs>
      <path d="M400 400H90C180 364 288 344 338 262C374 202 382 126 400 88Z" fill={`url(#${g})`} />
      <path d="M400 150C350 200 300 290 200 346C150 372 100 392 60 400H200C300 380 372 330 400 270Z" fill={sage} fillOpacity=".55" />
      <path d="M400 118C368 210 330 270 250 320C200 350 150 366 100 380" fill="none" stroke={gold} strokeWidth="2.2" />
    </svg>
  )
}

/** One ornate gold corner flourish (top-left); mirror it with scale utilities. */
function Flourish({ className, gold }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 220 220" className={className} aria-hidden="true">
      <defs><linearGradient id={g} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#E2C27D" /><stop offset=".5" stopColor={gold} /><stop offset="1" stopColor="#9C7A30" /></linearGradient></defs>
      <g fill="none" stroke={`url(#${g})`} strokeWidth="3.4" strokeLinecap="round">
        <path d="M8 212C8 120 30 56 100 30C146 13 196 24 198 56C200 84 164 90 154 68C146 52 164 42 176 52" />
        <path d="M24 212C26 150 44 104 88 82C112 70 138 70 146 84" strokeWidth="2.6" />
        <path d="M8 150C30 140 54 120 62 94" strokeWidth="2.4" /><path d="M70 8C100 8 130 4 160 10" strokeWidth="2.4" />
        <path d="M44 212C44 176 58 150 84 132C100 122 118 124 120 136C122 146 108 150 102 142" strokeWidth="2.4" />
      </g>
      <g fill={`url(#${g})`}>
        <circle cx="206" cy="60" r="6" /><circle cx="60" cy="14" r="5" /><circle cx="12" cy="60" r="5" /><circle cx="176" cy="52" r="3.6" />
        <path d="M22 100C34 84 52 82 62 90C52 104 36 108 22 100Z" /><path d="M110 22C122 8 142 6 154 14C142 28 124 30 110 22Z" />
        <path d="M100 100C112 92 126 94 130 104C120 112 108 110 100 100Z" />
      </g>
    </svg>
  )
}

function BotanicalSide({ className, flip, u }) {
  const stem = '#5E8A5A'
  const leaves = [[30, 690, -50, 1.5], [58, 610, 150, 1.4], [38, 540, -40, 1.4], [70, 470, 155, 1.3], [48, 400, -35, 1.3], [84, 330, 160, 1.2], [64, 262, -30, 1.1], [104, 198, 165, 1.0], [92, 140, -22, 0.9], [126, 90, 160, 0.8], [124, 44, -20, 0.7]]
  return (
    <svg viewBox="0 0 220 720" className={className} style={flip ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true">
      <defs><linearGradient id={`${u}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8DB382" /><stop offset="1" stopColor="#4F7B4F" /></linearGradient></defs>
      <path d="M22 720C14 560 50 380 120 220C150 150 170 90 150 20" stroke={stem} strokeWidth="3" fill="none" strokeLinecap="round" />
      {leaves.map(([x, y, r, s], i) => <Leaf key={i} x={x} y={y} r={r} s={s} fill={i % 3 === 0 ? `url(#${u}g)` : GREENS[i % 4]} op={0.92 - (i % 3) * 0.1} />)}
      {[[160, 40, 40], [140, 120, 10], [100, 260, 60]].map(([x, y, r], i) => <Leaf key={`t${i}`} x={x} y={y} r={r} s={0.7} fill={GREENS[(i + 2) % 4]} op={0.7} />)}
    </svg>
  )
}

/** Misty mountain sunrise used behind the "Elegant Modern" hero. */
function MountainScene({ className }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${g}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#C4D6E6" /><stop offset=".5" stopColor="#EAE3DA" /><stop offset="1" stopColor="#F7DDBF" /></linearGradient>
        <radialGradient id={`${g}o`} cx=".62" cy=".62" r=".5"><stop offset="0" stopColor="#FFF1D0" stopOpacity=".95" /><stop offset="1" stopColor="#FFF1D0" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${g}m`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#F3E6D6" stopOpacity=".85" /></linearGradient>
      </defs>
      <rect width="1000" height="700" fill={`url(#${g}s)`} /><rect width="1000" height="700" fill={`url(#${g}o)`} />
      <path d="M0 470L130 380L240 450L380 340L520 440L650 360L800 450L1000 380V700H0Z" fill="#B7C3CF" opacity=".75" />
      <path d="M0 520L110 450L230 510L360 420L500 520L640 440L790 520L1000 450V700H0Z" fill="#94A5B3" opacity=".8" />
      <rect y="440" width="1000" height="120" fill={`url(#${g}m)`} />
      <path d="M0 580L140 500L260 566L420 480L560 570L720 500L860 570L1000 520V700H0Z" fill="#6E8392" />
      <rect y="520" width="1000" height="110" fill={`url(#${g}m)`} opacity=".8" />
      <path d="M0 640C180 600 330 650 520 622C720 592 860 640 1000 618V700H0Z" fill="#53684A" />
      <path d="M0 668C200 640 360 676 560 654C760 632 880 672 1000 650V700H0Z" fill="#3E5238" />
      {Array.from({ length: 40 }, (_, i) => <path key={i} d={`M${i * 25 + 6} 700q2-24 6-34`} stroke="#C9A24A" strokeOpacity=".55" strokeWidth="2" fill="none" />)}
    </svg>
  )
}

/** The couple, seen from behind, looking at the view. */
function CoupleSilhouette({ className }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 330 440" className={className} aria-hidden="true">
      <defs><linearGradient id={g} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity=".95" /><stop offset="1" stopColor="#F2EEF0" stopOpacity=".55" /></linearGradient></defs>
      {/* groom */}
      <path d="M62 438L68 236L58 216C56 180 66 150 94 140L110 140C138 150 146 180 142 216L134 236L142 438Z" fill="#1E232F" />
      <path d="M96 138L98 158L106 158L108 138Z" fill="#E9CDB4" /><path d="M96 146L102 188L108 146Z" fill="#F4F1EC" />
      <ellipse cx="102" cy="112" rx="20" ry="25" fill="#2A211C" /><ellipse cx="102" cy="120" rx="17" ry="21" fill="#2A211C" />
      <path d="M58 216C46 238 44 262 50 290" stroke="#1E232F" strokeWidth="14" strokeLinecap="round" fill="none" />
      {/* bride: gown, long train and veil */}
      <path d="M168 438C168 330 176 270 196 214C204 190 232 190 240 214C258 270 270 330 286 438Z" fill={`url(#${g})`} />
      <path d="M196 438C230 424 300 430 328 438Z" fill="#fff" opacity=".9" />
      <path d="M206 214C214 180 222 176 232 180C246 186 250 214 244 232L232 250L210 250Z" fill="#fff" opacity=".96" />
      <path d="M236 142C262 150 292 196 308 262C316 306 322 372 328 436C300 360 270 300 250 252C240 226 238 180 236 142Z" fill="#fff" opacity=".6" />
      <ellipse cx="226" cy="132" rx="16" ry="22" fill="#7A4B2A" /><path d="M212 124C214 108 238 108 240 124C238 142 214 142 212 124Z" fill="#7A4B2A" />
      <path d="M142 232C156 240 170 238 190 226" stroke="#1E232F" strokeWidth="12" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/** Dark-green marble with flowing gold veins. */
function Marble({ className }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${g}b`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#0F3A2D" /><stop offset=".5" stopColor="#0A2B22" /><stop offset="1" stopColor="#0E3529" /></linearGradient>
        <radialGradient id={`${g}l`} cx=".3" cy=".2" r=".7"><stop offset="0" stopColor="#3C7A62" stopOpacity=".45" /><stop offset="1" stopColor="#3C7A62" stopOpacity="0" /></radialGradient>
        <filter id={`${g}f`}><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      <rect width="1000" height="1000" fill={`url(#${g}b)`} /><rect width="1000" height="1000" fill={`url(#${g}l)`} />
      <g fill="none" stroke="#E2C27D" strokeLinecap="round">
        <path d="M0 150C120 130 180 60 260 0" strokeWidth="3" /><path d="M0 190C140 170 220 110 300 0" strokeWidth="1.2" opacity=".7" />
        <path d="M1000 420C900 460 860 560 780 620C720 664 640 640 600 700" strokeWidth="3" />
        <path d="M1000 470C920 500 890 590 810 650" strokeWidth="1.2" opacity=".7" />
        <path d="M0 760C90 740 150 800 220 790C300 778 330 700 420 690" strokeWidth="2.4" />
        <path d="M640 0C660 90 610 150 660 230" strokeWidth="1.6" opacity=".8" />
        <path d="M300 1000C340 920 420 900 470 840" strokeWidth="2" opacity=".8" />
      </g>
      <g fill="none" stroke="#fff" strokeOpacity=".12" filter={`url(#${g}f)`} strokeWidth="14"><path d="M0 120C120 100 200 40 280 0" /><path d="M1000 400C900 440 860 540 780 600" /></g>
    </svg>
  )
}

/** Warm paper grain + soft vignette. */
function Grain({ className }) {
  const g = useUid()
  return (
    <svg className={className} preserveAspectRatio="none" aria-hidden="true">
      <defs><filter id={`${g}n`}><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 .45  0 0 0 0 .33  0 0 0 0 .2  0 0 0 .22 0" /></filter>
        <radialGradient id={`${g}v`} cx=".5" cy=".45" r=".75"><stop offset=".55" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#B99B76" stopOpacity=".22" /></radialGradient></defs>
      <rect width="100%" height="100%" filter={`url(#${g}n)`} /><rect width="100%" height="100%" fill={`url(#${g}v)`} />
    </svg>
  )
}

/** Soft watercolor wash for the botanical card. */
function Wash({ className, accent }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>{[['a', 0.2, 0.15], ['b', 0.85, 0.55], ['c', 0.5, 0.4]].map(([k, cx, cy]) => <radialGradient key={k} id={`${g}${k}`} cx={cx} cy={cy} r=".5"><stop offset="0" stopColor={accent} stopOpacity={k === 'c' ? 0.05 : 0.14} /><stop offset="1" stopColor={accent} stopOpacity="0" /></radialGradient>)}</defs>
      {['a', 'b', 'c'].map((k) => <rect key={k} width="1000" height="1000" fill={`url(#${g}${k})`} />)}
    </svg>
  )
}

/** Small emblem above the names: monogram in a laurel wreath, fleur-de-lis, or interlocking rings. */
export function Emblem({ kind, gold, ink, initials = ['O', 'J'], className = '' }) {
  if (!kind) return null
  if (kind === 'monogram') {
    return (
      <svg viewBox="0 0 160 110" className={cls('mx-auto', className)} aria-hidden="true">
        {[1, -1].map((d) => <g key={d} transform={d < 0 ? 'translate(160 0) scale(-1 1)' : undefined}>
          <path d="M26 96C8 78 6 44 28 16" stroke="#6F9468" strokeWidth="1.6" fill="none" />
          {Array.from({ length: 9 }, (_, i) => { const t = i / 8; return <Leaf key={i} x={26 - 14 * Math.sin(t * 3.14) + 2} y={96 - t * 80} r={-70 - t * 60 + (i % 2 ? 150 : 0)} s={0.28} fill="#6F9468" op={0.9} rib="rgba(255,255,255,.4)" /> })}
        </g>)}
        <text x="58" y="68" textAnchor="middle" fontSize="40" fill={ink} style={{ fontFamily: 'var(--font-display)', fontWeight: 500 }}>{initials[0]}</text>
        <line x1="80" y1="34" x2="80" y2="76" stroke={gold} strokeWidth="1.6" />
        <text x="102" y="68" textAnchor="middle" fontSize="40" fill={ink} style={{ fontFamily: 'var(--font-display)', fontWeight: 500 }}>{initials[1]}</text>
      </svg>
    )
  }
  if (kind === 'heart') {
    return <div className={cls('mx-auto grid aspect-square place-items-center rounded-full shadow-md', className)} style={{ background: gold, height: undefined }}><svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="#FFFDF8" aria-hidden="true"><path d="M12 21C5 15.5 2.5 11.6 2.5 8.2C2.5 5.4 4.6 3.5 7 3.5C9 3.5 11 4.8 12 6.8C13 4.8 15 3.5 17 3.5C19.4 3.5 21.5 5.4 21.5 8.2C21.5 11.6 19 15.5 12 21Z" /></svg></div>
  }
  if (kind === 'fleur') {
    return <svg viewBox="0 0 60 60" className={cls('mx-auto', className)} aria-hidden="true" fill={gold}><path d="M30 4C22 14 22 24 30 34C38 24 38 14 30 4Z" /><path d="M28 30C16 18 6 24 8 34C10 42 20 44 26 38C20 36 16 32 20 28C24 26 28 30 28 30Z" /><path d="M32 30C44 18 54 24 52 34C50 42 40 44 34 38C40 36 44 32 40 28C36 26 32 30 32 30Z" /><rect x="22" y="40" width="16" height="3.6" rx="1.8" /><path d="M30 44C26 50 26 54 30 58C34 54 34 50 30 44Z" /></svg>
  }
  return <svg viewBox="0 0 80 50" className={cls('mx-auto', className)} aria-hidden="true" fill="none" stroke={gold} strokeWidth="3"><circle cx="30" cy="25" r="17" /><circle cx="50" cy="25" r="17" /></svg>
}


/** Dried baby's-breath style sprig (warm tan), used by the Minimalism Brown template. */
export function DriedSprig({ className, flip = false }) {
  const stems = [
    { d: 'M78 420C70 300 82 180 118 36', pts: [[80, 330], [76, 270], [82, 210], [92, 150], [104, 96], [118, 44]] },
    { d: 'M76 380C54 330 40 270 34 190', pts: [[62, 340], [50, 290], [42, 236], [36, 190]] },
    { d: 'M80 300C110 250 130 200 142 130', pts: [[96, 262], [114, 222], [128, 176], [140, 134]] },
    { d: 'M84 230C62 200 52 160 50 110', pts: [[68, 206], [58, 170], [52, 128], [50, 106]] },
  ]
  const tones = ['#C9AE86', '#D8C29E', '#B89A70', '#E3D2B4']
  return (
    <svg viewBox="0 0 170 430" className={className} style={flip ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true">
      {stems.map((st, i) => <path key={i} d={st.d} stroke="#9A8060" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity=".85" />)}
      {stems.flatMap((st, i) => st.pts.flatMap(([x, y], j) => [0, 1, 2].map((k) => {
        const a = (i * 7 + j * 3 + k) * 1.9, r = 7 + ((i + j + k) % 3) * 2.5, cx = x + Math.cos(a) * (9 + k * 3), cy = y + Math.sin(a) * (9 + k * 3)
        return <g key={`${i}-${j}-${k}`}><circle cx={cx} cy={cy} r={r} fill={tones[(i + j + k) % 4]} opacity=".92" /><circle cx={cx} cy={cy} r={r * 0.35} fill="#8B6F47" opacity=".55" /><path d={`M${cx} ${cy}L${x} ${y}`} stroke="#9A8060" strokeWidth=".9" opacity=".6" /></g>
      })))}
    </svg>
  )
}

/** Wax seal with an embossed heart. */
export function WaxSeal({ className, tone = '#C7A778', initials, ink = '#7A5A2A' }) {
  const g = useUid()
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <defs><radialGradient id={g} cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#E9D3A8" /><stop offset=".6" stopColor={tone} /><stop offset="1" stopColor="#9C7B48" /></radialGradient></defs>
      <path d="M40 4C52 2 60 8 66 14C74 18 78 28 76 40C78 52 72 62 64 68C58 76 48 80 40 77C30 80 22 74 16 68C6 62 2 52 4 40C2 28 8 18 16 13C22 6 30 3 40 4Z" fill={`url(#${g})`} />
      <circle cx="40" cy="40" r="25" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" />
      {initials ? <text x="40" y="49" textAnchor="middle" fontSize="23" fill={ink} fillOpacity=".85" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, letterSpacing: '0.02em' }}>{initials}</text>
        : <path d="M40 54C26 44 22 35 28 29C33 24 38 27 40 32C42 27 47 24 52 29C58 35 54 44 40 54Z" fill="#B28F58" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" />}
    </svg>
  )
}

/** A tilted, taped instant photo with a wax seal. */
export function Polaroid({ src, className = '' }) {
  return (
    <figure className={cls('relative mx-auto w-[min(78cqw,22rem)] -rotate-3', className)}>
      <div className="bg-[#FFFDF8] p-[3.2cqw] pb-[10cqw] shadow-[0_18px_40px_-14px_rgba(70,45,20,.55)] @3xl:p-4 @3xl:pb-14">
        <img src={src} alt="" className="aspect-[4/5] w-full object-cover" />
      </div>
      <span className="absolute -top-3 left-1/2 h-7 w-24 -translate-x-1/2 rotate-2 bg-[#D9BF8F]/80 shadow-sm" aria-hidden="true" style={{ clipPath: 'polygon(0 8%,4% 0,8% 10%,100% 0,96% 100%,92% 90%,4% 100%)' }} />
      <WaxSeal className="absolute -bottom-5 -right-4 h-16 w-16 rotate-6 @3xl:h-20 @3xl:w-20" />
    </figure>
  )
}

/** Couple's own monogram: a logo image, or letters set inside a ring. */
export function MonogramMark({ src, text, gold, ink, className = '' }) {
  if (src) return <img src={src} alt="Monogram" className={cls('mx-auto w-auto max-w-[14rem] object-contain', className)} />
  if (!text) return null
  return (
    <div className={cls('mx-auto grid aspect-square place-items-center rounded-full border-[1.5px]', className)} style={{ borderColor: gold, color: ink }}>
      <span className="font-display text-[1.7em] font-medium leading-none tracking-wider">{text}</span>
    </div>
  )
}

/** Splits "Olivia & James" into two names (falls back to one line). */
export const splitNames = (couple = '') => { const p = String(couple).split(/\s*(?:&|\+|\band\b)\s*/i).map((s) => s.trim()).filter(Boolean); return p.length >= 2 ? [p[0], p.slice(1).join(' & ')] : [String(couple).trim()] }
export const initialsOf = (couple) => { const n = splitNames(couple); return [(n[0]?.[0] ?? 'A').toUpperCase(), (n[1]?.[0] ?? n[0]?.[1] ?? 'B').toUpperCase()] }

const NAME_FONT = { italic: 'font-display italic font-medium', caps: 'font-display font-medium uppercase tracking-[0.2em]', serif: 'font-display font-medium', script: 'font-script font-normal leading-[1.15]', sans: 'font-sans font-semibold tracking-tight' }
/** The couple's names, set in the template's style: "Olivia" on one line, "& James" below, ampersand in gold. */
export function Names({ couple, kind = 'serif', gold, className = '', as: Tag = 'h1', style, ...rest }) {
  const [a, b] = splitNames(couple)
  return (
    <Tag className={cls(NAME_FONT[kind] ?? NAME_FONT.serif, className)} style={style} {...rest}>
      <span className="block">{a}</span>
      {b && <span className="block"><span style={{ color: gold }}>&amp;</span> {b}</span>}
    </Tag>
  )
}

/** Frame drawn around the title block. */
function Frame({ kind, gold }) {
  const base = 'pointer-events-none absolute -z-10'
  if (kind === 'thin') return <div className={cls(base, 'inset-4 border @3xl:inset-8')} style={{ borderColor: gold, opacity: 0.55 }} />
  if (kind === 'double') return <><div className={cls(base, 'inset-3 border-2 @3xl:inset-5')} style={{ borderColor: gold }} /><div className={cls(base, 'inset-5 border @3xl:inset-7')} style={{ borderColor: gold, opacity: 0.7 }} /></>
  const shape = kind === 'round' ? 'rounded-[3.5rem] left-1/2 -translate-x-1/2 w-[min(88cqw,40rem)] inset-y-5' : kind === 'oval' ? 'rounded-t-full rounded-b-[5rem] left-1/2 -translate-x-1/2 w-[min(80cqw,36rem)] inset-y-5' : 'rounded-t-full left-1/2 -translate-x-1/2 w-[min(80cqw,36rem)] inset-y-5'
  return <div className={cls(base, shape, 'border-[1.5px]')} style={{ borderColor: gold }} />
}

/**
 * Template artwork layer. Render as the first child of the (relative, isolate, overflow-hidden) hero.
 * Props are the resolved colors, so custom theme colors recolor the art.
 */
/** Deep-green banner with a curved lower edge across the top of the Forest Banner template. */
function GreenBand({ className, green }) {
  return <svg viewBox="0 0 400 70" preserveAspectRatio="none" className={className} aria-hidden="true"><path d="M0 0H400V38C300 72 100 72 0 38Z" fill={green} /><path d="M0 48C100 82 300 82 400 48" fill="none" stroke="#B8976B" strokeWidth="1.2" opacity=".8" /></svg>
}

/** Soft sea waves along the bottom and a low gold sun (Coastal Vows). */
function Coastal({ className, accent, gold }) {
  const w = (d, o) => <path d={d} fill={accent} fillOpacity={o} />
  return (
    <div className={className}>
      <svg viewBox="0 0 120 120" className="absolute right-[7cqw] top-[12cqw] w-[20cqw] max-w-[9rem]" aria-hidden="true"><circle cx="60" cy="60" r="58" fill={gold} fillOpacity=".12" /><circle cx="60" cy="60" r="40" fill={gold} fillOpacity=".22" /><circle cx="60" cy="60" r="24" fill={gold} fillOpacity=".55" /></svg>
      <svg viewBox="0 0 400 130" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[26cqw] max-h-[14rem] w-full" aria-hidden="true">
        {w('M0 58C50 38 100 78 160 58C220 38 280 78 340 58C370 48 390 52 400 56V130H0Z', 0.09)}
        {w('M0 78C60 56 120 98 190 76C250 58 320 94 400 72V130H0Z', 0.15)}
        {w('M0 100C70 82 140 116 220 98C290 84 350 110 400 96V130H0Z', 0.26)}
        <path d="M0 78C60 56 120 98 190 76C250 58 320 94 400 72" fill="none" stroke={gold} strokeWidth="1.4" strokeOpacity=".7" />
      </svg>
    </div>
  )
}

/** Three stacked arches and a sun, in earthy tones (Boho Sunset). */
function BohoArches({ className, accent, gold }) {
  const arch = (x, w, top, o) => { const r = w / 2; return <path d={`M${x} 220V${top + r}A${r} ${r} 0 0 1 ${x + w} ${top + r}V220Z`} fill={accent} fillOpacity={o} /> }
  return (
    <svg viewBox="0 0 300 220" preserveAspectRatio="xMidYMax meet" className={className} aria-hidden="true">
      {arch(10, 280, 36, 0.12)}{arch(46, 208, 62, 0.2)}{arch(82, 136, 92, 0.32)}
      <circle cx="150" cy="150" r="24" fill={gold} fillOpacity=".75" />
      {Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 12; return <circle key={i} cx={150 + Math.cos(a) * 36} cy={150 + Math.sin(a) * 36} r="1.7" fill={gold} /> })}
      {[[24, 40], [276, 52], [40, 24], [262, 26]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.2" fill={gold} fillOpacity=".7" />)}
    </svg>
  )
}

/** A single olive sprig (Sand Minimal). */
function OliveSprig({ className, gold, bg }) {
  return (
    <svg viewBox="0 0 120 60" className={className} aria-hidden="true" fill="none">
      {bg && <rect x="0" y="23" width="120" height="18" fill={bg} />}
      <path d="M4 32C34 24 82 24 116 32" stroke={gold} strokeWidth="1.3" strokeLinecap="round" />
      {[16, 32, 48, 64, 80, 96].map((x, i) => { const y = 28 + Math.sin(i * 0.5) * 1.5; return <g key={x} fill={gold} fillOpacity=".7"><path d={`M${x} ${y}C${x + 3} ${y - 9} ${x + 10} ${y - 12} ${x + 12} ${y - 11}C${x + 11} ${y - 3} ${x + 7} ${y + 1} ${x} ${y}Z`} /><path d={`M${x + 4} ${y + 1}C${x + 7} ${y + 10} ${x + 14} ${y + 13} ${x + 16} ${y + 12}C${x + 15} ${y + 4} ${x + 11} ${y} ${x + 4} ${y + 1}Z`} /></g> })}
    </svg>
  )
}

/** Night sky: a soft glow, scattered gold stars and a crescent moon (Midnight Stars). */
function Midnight({ className, gold, bg, photo }) {
  const stars = Array.from({ length: 44 }, (_, i) => ({ x: (i * 37 + 11) % 100, y: (i * 53 + 7) % 92, s: 1.5 + ((i * 7) % 4) * 0.9, o: 0.3 + ((i * 13) % 6) * 0.1 }))
  return (
    <div className={className}>
      {!photo && <div className="absolute inset-0" style={{ background: `radial-gradient(120% 70% at 50% 0%, color-mix(in srgb, ${gold} 16%, ${bg}) 0%, ${bg} 62%)` }} />}
      {stars.map((st, i) => <span key={i} className="absolute rounded-full" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, background: gold, opacity: st.o }} />)}
      <svg viewBox="0 0 60 60" className="absolute right-[8cqw] top-[7cqw] w-[13cqw] max-w-[5.5rem]" aria-hidden="true"><path d="M38 5A26 26 0 1 0 55 44A21 21 0 1 1 38 5Z" fill={gold} fillOpacity=".9" /></svg>
      {[[16, 12], [78, 30], [24, 62], [86, 70]].map(([x, y], i) => <svg key={i} viewBox="0 0 20 20" className="absolute w-[3.2cqw] min-w-3 max-w-6" style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true"><path d="M10 0L12.2 7.8L20 10L12.2 12.2L10 20L7.8 12.2L0 10L7.8 7.8Z" fill={gold} /></svg>)}
    </div>
  )
}

/** A palm frond: a curved rib with paired leaflets. */
function Frond({ className, fill }) {
  const pts = Array.from({ length: 11 }, (_, i) => { const t = (i + 1) / 12, u = 1 - t, x = u * u * 8 + 2 * u * t * 70 + t * t * 190, y = u * u * 192 + 2 * u * t * 80 + t * t * 14, a = Math.atan2(2 * u * (80 - 192) + 2 * t * (14 - 80), 2 * u * (70 - 8) + 2 * t * (190 - 70)) * 180 / Math.PI; return { x, y, a, l: 46 - i * 2.6 } })
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <path d="M8 192Q70 80 190 14" fill="none" stroke={fill} strokeWidth="2.4" strokeLinecap="round" strokeOpacity=".8" />
      {pts.map((p, i) => [-1, 1].map((sd) => <path key={`${i}${sd}`} d={`M0 0Q${p.l * 0.5} ${-9 * sd} ${p.l} ${-2 * sd}Q${p.l * 0.5} ${3 * sd} 0 0Z`} fill={fill} fillOpacity={0.5 + (i % 3) * 0.1} transform={`translate(${p.x} ${p.y}) rotate(${p.a + sd * 52})`} />))}
    </svg>
  )
}

function Tropical({ className, accent, gold }) {
  return (
    <div className={className}>
      <div className="absolute inset-0" style={{ background: `radial-gradient(70% 45% at 50% 100%, color-mix(in srgb, ${gold} 22%, transparent), transparent)` }} />
      <Frond fill={accent} className="absolute -left-[3cqw] -top-[3cqw] w-[min(52cqw,24rem)] -scale-y-100 rotate-[200deg]" />
      <Frond fill={accent} className="absolute -right-[3cqw] -bottom-[3cqw] w-[min(52cqw,24rem)] rotate-[20deg]" />
      <Frond fill={accent} className="absolute -right-[6cqw] -top-[4cqw] w-[min(34cqw,15rem)] -scale-x-100 opacity-70" />
    </div>
  )
}

/** Rows of purple lavender sprigs along the bottom edge and a lilac wash (Lavender Fields). */
function Lavender({ className, accent, gold }) {
  const sprig = (x, h, k) => (
    <g key={k}>
      <path d={`M${x} 150C${x - 2} ${150 - h * 0.5} ${x + 2} ${150 - h * 0.8} ${x} ${150 - h}`} stroke="#7C8F62" strokeWidth="1.4" fill="none" />
      {Array.from({ length: 9 }, (_, i) => { const y = 150 - h + 4 + i * 6.5, w = 5 - i * 0.28; return <g key={i} fill={i % 2 ? accent : gold}><ellipse cx={x - 3.5} cy={y} rx={w * 0.6} ry={3.6} transform={`rotate(-28 ${x - 3.5} ${y})`} /><ellipse cx={x + 3.5} cy={y + 2} rx={w * 0.6} ry={3.6} transform={`rotate(28 ${x + 3.5} ${y + 2})`} /></g> })}
    </g>
  )
  const xs = [14, 38, 62, 90, 118, 146, 174, 202, 230, 258, 286, 314, 342, 370, 392]
  return (
    <div className={className}>
      <div className="absolute inset-0" style={{ background: `radial-gradient(80% 50% at 50% 0%, color-mix(in srgb, ${gold} 20%, transparent), transparent 70%)` }} />
      <svg viewBox="0 0 400 150" className="absolute inset-x-0 bottom-0 w-full" aria-hidden="true">{xs.map((x, i) => sprig(x, 70 + ((i * 29) % 46), i))}</svg>
      <svg viewBox="0 0 400 150" className="absolute inset-x-0 top-0 w-full -scale-y-100 opacity-60" aria-hidden="true">{[20, 70, 140, 260, 330, 380].map((x, i) => sprig(x, 44 + ((i * 17) % 22), i))}</svg>
    </div>
  )
}

/** Black-and-white: a heavy frame, corner crosses and a thick rule (Editorial Mono). */
function Editorial({ className, gold }) {
  const cross = (pos) => <svg viewBox="0 0 20 20" className={cls('absolute w-4 @3xl:w-6', pos)} aria-hidden="true"><path d="M10 1V19M1 10H19" stroke={gold} strokeWidth="2" /></svg>
  return (
    <div className={className}>
      <div className="absolute inset-x-[9%] top-[2.1rem] h-[0.5rem] @3xl:top-[2.8rem] @3xl:h-[0.8rem]" style={{ background: gold }} />
      <div className="absolute inset-x-[9%] top-[2.1rem] mt-[0.8rem] h-px @3xl:top-[2.8rem] @3xl:mt-[1.25rem]" style={{ background: gold }} />
      {cross('left-6 bottom-6 @3xl:left-10 @3xl:bottom-10')}{cross('right-6 bottom-6 @3xl:right-10 @3xl:bottom-10')}
    </div>
  )
}

/** Overlapping soft blobs of blush, peach, sage and lilac (Watercolor Blush). */
function Watercolor({ className, accent, gold }) {
  const blob = (pos, color, o) => <div className={cls('absolute rounded-full blur-3xl', pos)} style={{ background: color, opacity: o }} />
  return (
    <div className={className}>
      {blob('-left-[14cqw] -top-[10cqw] h-[56cqw] w-[56cqw] max-h-[26rem] max-w-[26rem]', accent, 0.34)}
      {blob('-right-[12cqw] top-[30%] h-[40cqw] w-[40cqw] max-h-[20rem] max-w-[20rem]', '#BFD4C0', 0.5)}
      {blob('-bottom-[14cqw] -right-[8cqw] h-[56cqw] w-[56cqw] max-h-[26rem] max-w-[26rem]', gold, 0.3)}
      {blob('-bottom-[10cqw] left-[4cqw] h-[34cqw] w-[34cqw] max-h-[16rem] max-w-[16rem]', '#D9C5E6', 0.45)}
    </div>
  )
}

/** Fallen leaves in rust, mustard and olive clustered in two corners (Autumn Harvest). */
function FallenLeaf({ x, y, r, s, c }) {
  return <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><path d="M0 0C10 -16 30 -18 44 -4C32 12 12 14 0 0Z" fill={c} /><path d="M2 0C16 -4 30 -4 42 -4" stroke="rgba(0,0,0,.22)" strokeWidth="1.2" fill="none" /></g>
}
function Autumn({ className, accent, gold }) {
  const cols = [accent, gold, '#7C7A3A', '#A8421F', '#D6A24A']
  const cluster = (key) => (
    <svg key={key} viewBox="0 0 200 200" className={key ? 'absolute -bottom-[2cqw] -right-[2cqw] w-[min(46cqw,20rem)] rotate-180' : 'absolute -left-[2cqw] -top-[2cqw] w-[min(46cqw,20rem)]'} aria-hidden="true">
      {[[18, 40, 20, 1.5], [70, 24, 60, 1.2], [26, 100, -30, 1.3], [96, 64, 25, 0.95], [60, 130, 40, 1.05], [128, 18, 80, 0.85], [10, 158, -10, 0.9], [112, 112, 55, 0.7]].map(([x, y, r, sc], i) => <FallenLeaf key={i} x={x} y={y} r={r} s={sc} c={cols[i % cols.length]} />)}
    </svg>
  )
  return <div className={className}>{cluster(0)}{cluster(1)}</div>
}

/* ---------- Wedding-themed designs ---------- */

const LEAF = 'M0 0C6 -9 17 -9 24 0C17 9 6 9 0 0Z'

/** A small wildflower head: kind 0 daisy, 1 bluebell, 2 buttercup, 3 pink blossom. */
function Wildbloom({ x, y, k, s = 1, gold }) {
  const petals = (n, rx, ry, off, fill, stroke) => Array.from({ length: n }, (_, i) => <ellipse key={i} cx="0" cy={-off} rx={rx} ry={ry} fill={fill} stroke={stroke} strokeWidth=".6" transform={`rotate(${(360 / n) * i})`} />)
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {k === 0 && <>{petals(9, 2.6, 7, 7, '#FFFFFF', '#E3DDCB')}<circle r="4.2" fill={gold} /></>}
      {k === 1 && <>{[-9, 0, 9].map((dx, i) => <path key={i} d={`M${dx * 0.3} 0C${dx - 5} 6 ${dx - 6} 14 ${dx} 16C${dx + 6} 14 ${dx + 5} 6 ${dx * 0.3} 0Z`} fill={i === 1 ? '#7C8FD6' : '#9AAAE0'} />)}</>}
      {k === 2 && <>{petals(5, 5.2, 6, 5.5, '#F4D35E', '#D9B23A')}<circle r="3" fill="#D98E1F" /></>}
      {k === 3 && <>{petals(5, 4.6, 5.4, 5, '#F4B6C2', '#E48CA1')}<circle r="2.6" fill="#F2D16B" /></>}
    </g>
  )
}

/** Bottom-edge meadow of wildflowers and grass, plus a trailing vine in each top corner (Wildflower Meadow). */
function Wildflower({ className, accent, gold }) {
  const xs = Array.from({ length: 50 }, (_, i) => ({ x: 10 + i * 24 + (i % 3) * 3, h: 30 + ((i * 29) % 40), k: i % 4 }))
  const vine = (flip) => (
    <svg viewBox="0 0 200 210" className={cls('absolute top-0 w-[min(40cqw,18rem)]', flip ? 'right-0 -scale-x-100' : 'left-0')} aria-hidden="true">
      <path d="M-4 18C60 22 108 64 126 200" fill="none" stroke="#6E8B52" strokeWidth="2.2" strokeLinecap="round" />
      {[[22, 20, 20], [48, 30, 36], [74, 48, 55], [96, 80, 72], [108, 118, 84], [116, 156, 90]].map(([lx, ly, r], i) => <g key={i} fill={accent} fillOpacity={0.8 - (i % 2) * 0.15} transform={`translate(${lx} ${ly}) rotate(${r + (i % 2 ? 150 : -20)}) scale(${0.9 + (i % 3) * 0.12})`}><path d={LEAF} /></g>)}
      <Wildbloom x={38} y={46} k={3} s={1.2} gold={gold} /><Wildbloom x={82} y={70} k={1} s={1.1} gold={gold} /><Wildbloom x={116} y={104} k={2} s={1.2} gold={gold} /><Wildbloom x={124} y={178} k={0} s={1.1} gold={gold} />
    </svg>
  )
  return (
    <div className={className}>
      {vine(false)}{vine(true)}
      <svg viewBox="0 0 1200 130" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[6.5rem] w-full @3xl:h-[8rem]" aria-hidden="true">
        {xs.map(({ x, h }, i) => <path key={`g${i}`} d={`M${x} 130C${x + 2} ${130 - h * 0.55} ${x - 3} ${130 - h * 0.8} ${x + 4} ${130 - h}`} fill="none" stroke={i % 2 ? '#7F9A5E' : '#5E7C47'} strokeWidth="2" strokeLinecap="round" />)}
        {xs.map(({ x, h }, i) => i % 2 === 0 && <g key={`l${i}`} fill="#6E8B52" fillOpacity=".85" transform={`translate(${x} ${130 - h * 0.4}) rotate(${i % 4 ? -35 : 215})`}><path d={LEAF} /></g>)}
        {xs.map(({ x, h, k }, i) => <Wildbloom key={`b${i}`} x={x + 4} y={130 - h - 4} k={k} s={0.95 + (i % 3) * 0.15} gold={gold} />)}
      </svg>
    </div>
  )
}

/** One continuous line-drawn bloom with stem, leaves and a bud (Line Bloom). */
function LineBloom({ className, gold }) {
  const petal = 'M0 0C-27 -26 -25 -78 0 -98C25 -78 27 -26 0 0Z'
  return (
    <svg viewBox="0 0 260 340" className={className} aria-hidden="true" fill="none" stroke={gold} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
      <g transform="translate(140 124)">
        {[0, 70, 140, 215, 290].map((r, i) => <g key={r} transform={`rotate(${r}) scale(${1 - (i % 2) * 0.1})`}><path d={petal} /><path d="M0 -10C-7 -40 -5 -68 0 -86M-9 -30C-14 -48 -12 -64 -6 -74M9 -30C14 -48 12 -64 6 -74" strokeOpacity=".7" /></g>)}
        {Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, r = 20 + (i % 3) * 5; return <g key={i}><path d={`M0 0L${Math.cos(a) * r} ${Math.sin(a) * r}`} /><circle cx={Math.cos(a) * (r + 3)} cy={Math.sin(a) * (r + 3)} r="1.7" fill={gold} stroke="none" /></g> })}
        <circle r="5" />
      </g>
      <path d="M140 124C152 196 124 262 98 336" />
      <path d="M130 230C96 214 72 222 58 242C86 252 110 248 130 230Z" /><path d="M130 230C106 232 82 236 62 242" strokeOpacity=".7" />
      <path d="M118 282C150 262 176 268 190 288C160 298 136 296 118 282Z" /><path d="M118 282C146 282 170 284 188 288" strokeOpacity=".7" />
      <path d="M52 72C44 52 54 34 70 28C80 46 74 64 52 72Z" /><path d="M52 72C60 56 64 44 70 28" strokeOpacity=".7" /><path d="M52 72C64 100 82 122 100 134" />
    </svg>
  )
}

/** A hydrangea-style cluster of white blossoms with a few pink buds and leaves. */
function Blossoms({ className, gold }) {
  const dots = [[40, 52, 15], [66, 38, 14], [92, 54, 15], [52, 78, 15], [80, 82, 15], [30, 86, 12], [104, 84, 12], [66, 62, 13]]
  return (
    <svg viewBox="0 0 140 130" className={className} aria-hidden="true">
      {[[22, 104, 200], [112, 108, -20], [66, 112, 250]].map(([x, y, r], i) => <g key={i} fill="#6F9470" fillOpacity=".85" transform={`translate(${x} ${y}) rotate(${r}) scale(1.5)`}><path d={LEAF} /></g>)}
      {dots.map(([x, y, r], i) => <g key={i}><circle cx={x} cy={y} r={r} fill="#FFFFFF" stroke="#E4E9DE" strokeWidth=".8" /><circle cx={x} cy={y} r={r * 0.28} fill={i % 3 ? '#F5E9B8' : gold} fillOpacity=".8" /></g>)}
      {[[28, 40], [100, 100], [58, 96]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5" fill="#F4B6C2" />)}
    </svg>
  )
}

/** Soft green floral wash with a frosted-glass arch over it (Frosted Arch). */
function Frosted({ className, accent, gold, photo }) {
  return (
    <div className={className}>
      {!photo && <div className="absolute inset-0" style={{ background: `radial-gradient(60% 38% at 12% 8%, rgba(255,255,255,.75), transparent), radial-gradient(55% 40% at 92% 26%, color-mix(in srgb, ${accent} 55%, white), transparent), radial-gradient(70% 45% at 20% 92%, color-mix(in srgb, ${accent} 60%, white), transparent), radial-gradient(60% 40% at 86% 96%, rgba(255,255,255,.6), transparent)` }} />}
      <Blossoms gold={gold} className="absolute -left-[3cqw] top-[2%] w-[min(40cqw,15rem)]" />
      <Blossoms gold={gold} className="absolute -right-[3cqw] bottom-[2%] w-[min(40cqw,15rem)] rotate-180" />
      <div className="absolute inset-y-[4%] left-1/2 w-[min(84cqw,34rem)] -translate-x-1/2 rounded-b-[2.5rem] rounded-t-full border border-white/70 bg-white/30 shadow-[0_20px_60px_-24px_rgba(20,50,30,.5)] backdrop-blur-md" />
    </div>
  )
}

/** One ornate corner: a scroll, a cluster of white blossoms and leaves. */
function BaroqueCorner({ className, gold, bg }) {
  const rose = (x, y, r) => <g transform={`translate(${x} ${y})`}>{Array.from({ length: 6 }, (_, i) => <ellipse key={i} cx="0" cy={-r * 0.62} rx={r * 0.42} ry={r * 0.62} fill="#FFFFFF" stroke={gold} strokeWidth=".7" transform={`rotate(${i * 60})`} />)}<circle r={r * 0.32} fill={gold} fillOpacity=".85" /></g>
  return (
    <svg viewBox="0 0 160 160" className={className} aria-hidden="true">
      {bg && <rect x="0" y="0" width="160" height="160" fill={bg} />}
      <path d="M12 150V62C12 34 34 12 62 12H150" fill="none" stroke={gold} strokeWidth="1.6" />
      <path d="M26 150V74C26 48 48 26 74 26H150" fill="none" stroke={gold} strokeWidth=".8" strokeOpacity=".7" />
      <path d="M44 120C34 100 40 78 58 70C74 64 86 78 78 90C72 98 60 94 62 86" fill="none" stroke={gold} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M120 44C100 34 78 40 70 58C64 74 78 86 90 78C98 72 94 60 86 62" fill="none" stroke={gold} strokeWidth="1.4" strokeLinecap="round" />
      {[[100, 70, 40], [54, 108, -140]].map(([x, y, r], i) => <g key={i} fill="#8DA583" fillOpacity=".8" transform={`translate(${x} ${y}) rotate(${r}) scale(1.1)`}><path d={LEAF} /></g>)}
      {rose(40, 40, 22)}{rose(76, 28, 13)}{rose(28, 78, 13)}{rose(66, 62, 10)}
    </svg>
  )
}

function Baroque({ className, gold, bg }) {
  const c = 'absolute w-[min(30cqw,13rem)]'
  return (
    <div className={className}>
      <div className="absolute inset-3 border-[1.5px] @3xl:inset-5" style={{ borderColor: gold }} />
      <div className="absolute inset-[1.15rem] border @3xl:inset-8" style={{ borderColor: gold, opacity: 0.6 }} />
      <BaroqueCorner gold={gold} bg={bg} className={cls(c, 'left-1 top-1 @3xl:left-3 @3xl:top-3')} />
      <BaroqueCorner gold={gold} bg={bg} className={cls(c, 'right-1 top-1 -scale-x-100 @3xl:right-3 @3xl:top-3')} />
      <BaroqueCorner gold={gold} bg={bg} className={cls(c, 'bottom-1 left-1 -scale-y-100 @3xl:bottom-3 @3xl:left-3')} />
      <BaroqueCorner gold={gold} bg={bg} className={cls(c, 'bottom-1 right-1 scale-[-1] @3xl:bottom-3 @3xl:right-3')} />
    </div>
  )
}

/** Deep red with a fine gold lattice and a darker curved band across the top (Crimson Gold). */
function Crimson({ className, accent, bg, photo }) {
  const u = useUid()
  return (
    <div className={className}>
      <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs><pattern id={`${u}lat`} width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="22" cy="22" r="15" fill="none" stroke={accent} strokeWidth=".8" /><circle cx="0" cy="0" r="15" fill="none" stroke={accent} strokeWidth=".8" /><circle cx="44" cy="0" r="15" fill="none" stroke={accent} strokeWidth=".8" /><circle cx="0" cy="44" r="15" fill="none" stroke={accent} strokeWidth=".8" /><circle cx="44" cy="44" r="15" fill="none" stroke={accent} strokeWidth=".8" /></pattern></defs>
        <rect width="100%" height="100%" fill={`url(#${u}lat)`} opacity=".16" />
      </svg>
      {!photo && <div className="absolute inset-0" style={{ background: `radial-gradient(70% 50% at 50% 38%, color-mix(in srgb, ${bg} 70%, black) 0%, transparent 70%)`, opacity: 0.55 }} />}
      <GreenBand green={`color-mix(in srgb, ${bg} 62%, black)`} className="absolute left-0 top-0 h-[4rem] w-full @3xl:h-[6rem]" />
    </div>
  )
}

/** Giant "LOVE" with a script line across it (Love Letters). */
function LoveLetters({ className, accent }) {
  return (
    <div className={className}>
      <p className="absolute inset-x-0 top-[1.5rem] select-none text-center font-display font-semibold leading-[0.9] tracking-[-0.04em]" style={{ color: accent, fontSize: 'min(34cqw, 19rem)' }}>LOVE</p>
      <p className="absolute left-[8%] top-[0.4rem] -rotate-6 select-none whitespace-nowrap font-script leading-none @3xl:left-[14%] @3xl:top-[1rem]" style={{ color: `color-mix(in srgb, ${accent} 30%, #1d1215)`, fontSize: 'min(11cqw, 6rem)' }}>all you need is</p>
    </div>
  )
}

/** A string of pearls drawn as dotted strokes, forming a tall arch, with blossoms (Pearl Ivory). */
function Pearl({ className, gold, photo }) {
  const d = 'M26 700V150A124 124 0 0 1 274 150V700'
  return (
    <div className={className}>
      {!photo && <div className="absolute inset-0" style={{ background: 'radial-gradient(80% 45% at 50% 0%, rgba(255,255,255,.9), transparent 70%)' }} />}
      <svg viewBox="0 0 300 700" className="absolute left-1/2 top-[-2.2rem] w-[min(94cqw,46rem)] -translate-x-1/2 overflow-visible" aria-hidden="true" fill="none" strokeLinecap="round">
        <path d={d} stroke="#B9AE96" strokeWidth="13" strokeDasharray="0 20" transform="translate(0 1.6)" strokeOpacity=".55" />
        <path d={d} stroke="#CFC6B3" strokeWidth="12" strokeDasharray="0 20" />
        <path d={d} stroke="#FBF9F4" strokeWidth="9.5" strokeDasharray="0 20" transform="translate(-.6 -.6)" />
        <path d={d} stroke="#FFFFFF" strokeWidth="3" strokeDasharray="0 20" transform="translate(-2.2 -2.4)" />
      </svg>
      <Blossoms gold={gold} className="absolute -left-[4cqw] bottom-[1%] w-[min(36cqw,13rem)] opacity-95" />
      <Blossoms gold={gold} className="absolute -right-[4cqw] top-[3%] w-[min(30cqw,11rem)] rotate-[160deg] opacity-90" />
    </div>
  )
}

/** The couple's photo inside an arched window with a gold border (used by designs flagged `arch`). */
export function ArchPhoto({ src, gold, className = '' }) {
  return (
    <figure className={cls('relative mx-auto w-[min(66cqw,20rem)]', className)}>
      <div className="overflow-hidden rounded-t-full p-[5px] shadow-[0_22px_44px_-18px_rgba(0,0,0,.55)]" style={{ background: gold }}>
        <img src={src} alt="" className="aspect-[3/4] w-full rounded-t-full object-cover" />
      </div>
    </figure>
  )
}

export function Backdrop({ id, bg, accent, gold, photo = false, className = '' }) {
  const u = useUid()
  const corner = 'pointer-events-none absolute -z-10'
  let body = null
  if (id === 'floral') body = <><FloralCorner className={cls(corner, 'left-0 top-0 w-[min(46cqw,21rem)]')} /><FloralCorner className={cls(corner, 'bottom-0 right-0 w-[min(46cqw,21rem)] rotate-180')} /></>
  else if (id === 'minimalist') body = <><SwooshTL className={cls(corner, 'left-0 top-0 w-[min(52cqw,24rem)]')} bg={bg} green={accent} gold={gold} /><SwooshBR className={cls(corner, 'bottom-0 right-0 w-[min(52cqw,24rem)]')} green={accent} sage="#B9C9B0" gold={gold} /></>
  else if (id === 'classic') body = [['left-3 top-3 @3xl:left-5 @3xl:top-5', ''], ['right-3 top-3 @3xl:right-5 @3xl:top-5', '-scale-x-100'], ['bottom-3 left-3 @3xl:bottom-5 @3xl:left-5', '-scale-y-100'], ['bottom-3 right-3 @3xl:bottom-5 @3xl:right-5', 'scale-[-1]']].map(([pos, fl], i) => <Flourish key={i} gold={gold} className={cls(corner, pos, fl, 'w-[min(34cqw,11rem)]')} />)
  else if (id === 'luxury') body = photo ? null : <Marble className={cls(corner, 'inset-0 h-full w-full')} />
  else if (id === 'botanical') body = <>{!photo && <Wash accent={accent} className={cls(corner, 'inset-0 h-full w-full')} />}<BotanicalSide u={`${u}l`} className={cls(corner, 'left-[2cqw] top-1/2 h-[96%] w-auto -translate-y-1/2 max-w-[24cqw] @3xl:max-w-[44cqw]')} /><BotanicalSide u={`${u}r`} flip className={cls(corner, 'right-[2cqw] top-1/2 h-[96%] w-auto -translate-y-1/2 max-w-[24cqw] @3xl:max-w-[44cqw]')} /></>
  else if (id === 'brown') body = <>{!photo && <Grain className={cls(corner, 'inset-0 h-full w-full')} />}<DriedSprig className={cls(corner, 'left-[-2cqw] top-[6%] w-[min(24cqw,9rem)] opacity-90')} /><DriedSprig flip className={cls(corner, 'right-[-2cqw] top-[6%] w-[min(24cqw,9rem)] opacity-90')} /></>
  else if (id === 'green') body = <GreenBand green={accent} className={cls(corner, 'left-0 top-0 h-[5.5rem] w-full @3xl:h-[8rem]')} />
  else if (id === 'coastal') body = <Coastal accent={accent} gold={gold} className={cls(corner, 'inset-0')} />
  else if (id === 'boho') body = <BohoArches accent={accent} gold={gold} className={cls(corner, 'bottom-0 left-1/2 w-[min(84cqw,36rem)] -translate-x-1/2')} />
  else if (id === 'sand') body = <OliveSprig gold={gold} bg={photo ? null : bg} className={cls(corner, 'left-1/2 top-[-0.85rem] w-[7rem] -translate-x-1/2 @3xl:top-[-0.4rem] @3xl:w-[9rem]')} />
  else if (id === 'modern') body = photo ? null : <><MountainScene className={cls(corner, 'inset-0 h-full w-full')} /><CoupleSilhouette className={cls(corner, 'bottom-0 left-1/2 h-[min(19rem,46%)] w-auto -translate-x-1/2')} /></>
  else if (id === 'midnight') body = <Midnight gold={gold} bg={bg} photo={photo} className={cls(corner, 'inset-0')} />
  else if (id === 'tropical') body = <Tropical accent={accent} gold={gold} className={cls(corner, 'inset-0')} />
  else if (id === 'lavender') body = <Lavender accent={accent} gold={gold} className={cls(corner, 'inset-0')} />
  else if (id === 'editorial') body = <Editorial gold={gold} className={cls(corner, 'inset-0')} />
  else if (id === 'watercolor') body = <Watercolor accent={accent} gold={gold} className={cls(corner, 'inset-0 overflow-hidden')} />
  else if (id === 'autumn') body = <Autumn accent={accent} gold={gold} className={cls(corner, 'inset-0')} />
  else if (id === 'wildflower') body = <Wildflower accent={accent} gold={gold} className={cls(corner, 'inset-0')} />
  else if (id === 'linebloom') body = <><LineBloom gold={gold} className={cls(corner, '-right-[6cqw] -top-[3cqw] w-[min(60cqw,27rem)] rotate-[6deg] opacity-90')} /><LineBloom gold={gold} className={cls(corner, '-bottom-[10cqw] -left-[12cqw] w-[min(34cqw,15rem)] -rotate-[28deg] opacity-45')} /></>
  else if (id === 'frosted') body = <Frosted accent={accent} gold={gold} photo={photo} className={cls(corner, 'inset-0 overflow-hidden')} />
  else if (id === 'baroque') body = <Baroque gold={gold} bg={photo ? null : bg} className={cls(corner, 'inset-0')} />
  else if (id === 'crimson') body = <Crimson accent={accent} bg={bg} photo={photo} className={cls(corner, 'inset-0')} />
  else if (id === 'loveletters') body = <LoveLetters accent={accent} className={cls(corner, 'inset-0')} />
  else if (id === 'pearl') body = <Pearl gold={gold} photo={photo} className={cls(corner, 'inset-0 overflow-hidden')} />
  const t = TEMPLATE_FRAME[id]
  return <div className={cls('pointer-events-none absolute inset-0 -z-20', className)} aria-hidden="true">{!photo && <div className="absolute inset-0 -z-30" style={{ background: bg }} />}{body}{t && <Frame kind={t} gold={gold} />}</div>
}
const TEMPLATE_FRAME = { floral: 'round', classic: 'double', luxury: 'arch', botanical: 'oval', green: 'double', sand: 'thin', midnight: 'thin', editorial: 'double', watercolor: 'round', crimson: 'arch' }

/** Small ornamental divider (line · ornament · line). */
export function Ornament({ id, accent, className = '' }) {
  const leafy = id === 'floral' || id === 'botanical'
  return (
    <svg viewBox="0 0 160 16" className={cls('mx-auto h-4 w-40', className)} fill="none" stroke={accent} strokeWidth="1.2" aria-hidden="true">
      <path d="M0 8H62M98 8H160" strokeOpacity=".7" />
      {id === 'minimalist' ? <circle cx="80" cy="8" r="2.6" fill={accent} stroke="none" />
        : leafy ? <g fill={accent} fillOpacity=".85" stroke="none"><path d="M80 12C70 12 64 6 66 1C72 2 78 6 80 12Z" /><path d="M80 12C90 12 96 6 94 1C88 2 82 6 80 12Z" /><path d="M80 12C80 8 80 5 80 2" stroke={accent} /></g>
          : <g><path d="M80 13.4C80 13.4 72.4 9.2 72.4 5.3C72.4 3.1 74.1 1.7 75.9 1.7C77.7 1.7 79.2 2.8 80 4.4C80.8 2.8 82.3 1.7 84.1 1.7C85.9 1.7 87.6 3.1 87.6 5.3C87.6 9.2 80 13.4 80 13.4Z" fill={accent} fillOpacity=".9" stroke="none" /><path d="M66 8H71M89 8H94" /></g>}
    </svg>
  )
}

/** Gently falling petals / sparkles drawn with CSS. */
const DRIFT_COLOR = { floral: '#F3B6BA', brown: '#CDB48C', lavender: '#C9B3E6', watercolor: '#F2B8B5', autumn: '#C26A3A', wildflower: '#F4D35E', linebloom: '#C99A8A', frosted: '#FFFFFF' }
export function Drift({ id, accent }) {
  const kind = ['luxury', 'midnight', 'pearl', 'crimson', 'baroque'].includes(id) ? 'spark' : ['floral', 'botanical', 'brown', 'lavender', 'watercolor', 'autumn', 'wildflower', 'linebloom', 'frosted'].includes(id) ? 'petal' : null
  if (!kind) return null
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => <span key={i} className={`ea-drift ea-drift-${kind}`} style={{ left: `${(i * 8.3 + 4) % 100}%`, animationDelay: `${-i * 1.7}s`, animationDuration: `${11 + (i % 5) * 2.2}s`, background: kind === 'spark' ? '#E2C27D' : DRIFT_COLOR[id] ?? accent, '--s': `${0.6 + (i % 4) * 0.25}` }} />)}
    </div>
  )
}

/** Readable text color (white or deep green) for a solid button of the given hex color. */
export function onColor(hex) {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || '')
  if (!m) return '#FFFEFA'
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16))
  return 0.299 * r + 0.587 * g + 0.114 * b > 165 ? '#0B261F' : '#FFFEFA'
}

/** One layered peony: three rings of petals around a small core. */
function LayerPeony({ cx, cy, r, outer, mid, inner, core }) {
  const ring = (n, rr, len, wid, fill, rot) => Array.from({ length: n }, (_, i) => <ellipse key={`${rr}-${i}`} cx={cx} cy={cy - rr} rx={wid} ry={len} fill={fill} stroke="rgba(0,0,0,.22)" strokeWidth=".7" transform={`rotate(${rot + (i * 360) / n} ${cx} ${cy})`} />)
  return (
    <g>
      {ring(9, r * 0.6, r * 0.56, r * 0.4, outer, 0)}
      {ring(8, r * 0.4, r * 0.42, r * 0.3, mid, 20)}
      {ring(6, r * 0.22, r * 0.28, r * 0.2, inner, 8)}
      <circle cx={cx} cy={cy} r={r * 0.13} fill={core} />
      {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={cx + Math.cos(i * 0.7) * r * 0.2} cy={cy + Math.sin(i * 0.7) * r * 0.2} r={r * 0.025} fill="#E9C77A" />)}
    </g>
  )
}

/** A hand-built spray of burgundy and cream peonies, leaves and berry stems, drawn in the template's accent color. */
export function PeonySpray({ accent = '#7A2634', className = '' }) {
  const deep = `color-mix(in srgb, ${accent} 80%, #000000)`, rich = accent, soft = `color-mix(in srgb, ${accent} 62%, #ffffff)`
  const leaf = (x, y, rot, s = 1) => <path d="M0 0C10 -14 28 -16 40 -4C30 8 12 12 0 0Z" fill="#8E9468" stroke="rgba(0,0,0,.2)" strokeWidth=".7" transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} />
  return (
    <svg viewBox="0 0 220 330" className={className} aria-hidden="true">
      <path d="M150 330C140 250 120 180 150 20" stroke="#7B6A45" strokeWidth="1.6" fill="none" />
      <path d="M150 120C170 90 188 70 200 30" stroke="#7B6A45" strokeWidth="1.4" fill="none" />
      <path d="M150 200C120 170 100 150 96 110" stroke="#7B6A45" strokeWidth="1.4" fill="none" />
      {[[150, 24], [160, 46], [172, 66], [186, 44], [196, 30], [200, 54], [106, 126], [98, 108], [112, 142]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 3.6 : 4.6} fill={i % 2 ? deep : rich} stroke="rgba(0,0,0,.25)" strokeWidth=".6" />)}
      {leaf(128, 96, -150, 1)}{leaf(172, 160, -30, 1.1)}{leaf(112, 270, -160, 1.2)}{leaf(160, 290, -40, 1.1)}{leaf(76, 190, -170, 0.9)}{leaf(188, 236, -20, 1)}
      <LayerPeony cx={118} cy={186} r={46} outer={deep} mid={rich} inner={soft} core="#5A1A22" />
      <LayerPeony cx={142} cy={262} r={54} outer={rich} mid={deep} inner={soft} core="#4A1219" />
      <LayerPeony cx={170} cy={140} r={34} outer="#EBD9BC" mid="#F6EBD6" inner="#FBF4E6" core="#C9A24C" />
      <g transform="translate(78 250)">{Array.from({ length: 5 }, (_, i) => <ellipse key={i} cx="0" cy="-13" rx="9" ry="13" fill="#FBF6EC" stroke="rgba(0,0,0,.18)" strokeWidth=".7" transform={`rotate(${i * 72})`} />)}<circle r="5" fill="#C9A24C" /></g>
    </svg>
  )
}

const SCHEDULE_ICONS = [
  [/photo|picture|selfie/i, 'camera'], [/cake/i, 'cake'], [/cocktail|drinks?\b|\bbar\b/i, 'cocktail'],
  [/dinner|lunch|meal|feast|buffet|food|dining/i, 'plate'], [/toast|speech|champagne|wine/i, 'glass'],
  [/vow|ceremony|processional|exchange|ring/i, 'rings'], [/danc|music|band|\bdj\b|party/i, 'music'],
]
export const scheduleIconKind = (text) => SCHEDULE_ICONS.find(([re]) => re.test(String(text)))?.[1] ?? null

/** Small line icons for the schedule card (camera, cake, dinner plate, toast, rings, music, cocktail). */
export function ScheduleIcon({ kind, className = '', color = '#EBCB8B' }) {
  const p = { fill: 'none', stroke: color, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  const body = {
    camera: <><rect x="6" y="15" width="32" height="20" rx="4" {...p} /><path d="M15 15l2-5h10l2 5" {...p} /><circle cx="22" cy="25" r="6.5" {...p} /><circle cx="22" cy="25" r="2.4" fill={color} /></>,
    cake: <><rect x="8" y="30" width="28" height="7" rx="2" {...p} /><rect x="12" y="22" width="20" height="8" rx="2" {...p} /><rect x="16" y="15" width="12" height="7" rx="2" {...p} /><path d="M22 15v-5" {...p} /><circle cx="22" cy="8" r="1.6" fill={color} /></>,
    plate: <><circle cx="22" cy="22" r="13" {...p} /><circle cx="22" cy="22" r="7.5" {...p} /><path d="M4 9v10M7 9v10M4 14h3M40 9v22" {...p} /></>,
    glass: <><path d="M16 6h12l-1.5 12a4.5 4.5 0 0 1-9 0z" {...p} /><path d="M22 22v13M16 37h12" {...p} /><path d="M19 12h6" {...p} /></>,
    rings: <><circle cx="16" cy="25" r="9" {...p} /><circle cx="28" cy="25" r="9" {...p} /><path d="M13 13l3-4 3 4-3 3z" {...p} /></>,
    music: <><path d="M16 31V10l17-4v21" {...p} /><circle cx="12" cy="32" r="4.5" {...p} /><circle cx="29" cy="28" r="4.5" {...p} /></>,
    cocktail: <><path d="M7 9h30L22 24z" {...p} /><path d="M22 24v12M15 37h14" {...p} /><circle cx="30" cy="6" r="2.4" {...p} /></>,
  }[kind]
  if (!body) return null
  return <svg viewBox="0 0 44 44" className={className} aria-hidden="true">{body}</svg>
}
