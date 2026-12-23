// Illustrated artwork for each invitation template. Everything is drawn in SVG and recolored from the
// template (or the couple's custom colors), so a template looks complete even before a photo is uploaded.
const GOLD = '#C5A15B'

const Leaf = ({ x, y, r = 0, s = 1, fill, op = 1 }) => <path transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} d="M0 0C22 -34 66 -44 100 -32C78 -4 34 12 0 0Z" fill={fill} fillOpacity={op} />
const Bloom = ({ x, y, r = 60, n = 8, fill, center = GOLD, op = 1 }) => (
  <g transform={`translate(${x} ${y})`} opacity={op}>
    {Array.from({ length: n }, (_, i) => <ellipse key={i} cx="0" cy={-r * 0.56} rx={r * 0.3} ry={r * 0.56} fill={fill} fillOpacity=".8" transform={`rotate(${(i * 360) / n})`} />)}
    {Array.from({ length: n }, (_, i) => <ellipse key={`b${i}`} cx="0" cy={-r * 0.32} rx={r * 0.18} ry={r * 0.32} fill="#fff" fillOpacity=".22" transform={`rotate(${(i * 360) / n + 180 / n})`} />)}
    <circle r={r * 0.17} fill={center} /><circle r={r * 0.08} fill="#fff" fillOpacity=".5" />
  </g>
)
/** A leafy stem growing from (x,y). */
const Branch = ({ x, y, r = 0, s = 1, fill, dark, flip = false }) => (
  <g transform={`translate(${x} ${y}) rotate(${r}) scale(${flip ? -s : s} ${s})`}>
    <path d="M0 0C20 -150 -10 -300 30 -460" stroke={dark} strokeWidth="3" strokeLinecap="round" fill="none" />
    {[[10, -50, -28], [14, -50, 152], [6, -130, -22], [10, -140, 158], [8, -210, -30], [16, -230, 150], [22, -300, -34], [26, -320, 146], [30, -390, -40], [30, -420, 130]].map(([lx, ly, lr], i) => <Leaf key={i} x={lx} y={ly} r={lr} s={0.9 - i * 0.04} fill={i % 2 ? fill : dark} op={i % 2 ? 0.7 : 0.45} />)}
  </g>
)

const ART = {
  floral: ({ W, H, m, c }) => (<>
    <defs><radialGradient id="fl-g" cx=".5" cy=".5" r=".8"><stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor={c.accent} stopOpacity=".12" /></radialGradient></defs>
    <rect width={W} height={H} fill="url(#fl-g)" />
    {[0, 1].map((k) => <g key={k} transform={k ? `translate(${W} ${H}) rotate(180)` : undefined}>
      {[[0.14, 0.2, 40], [0.2, 0.11, -10], [0.1, 0.33, 75], [0.3, 0.13, 20], [0.05, 0.43, 95], [0.38, 0.06, 5]].map(([lx, ly, lr], i) => <Leaf key={i} x={lx * m} y={ly * m} r={lr} s={m / 520} fill="#8FAE88" op={0.7 - (i % 2) * 0.2} />)}
      <Bloom x={0.05 * m} y={0.07 * m} r={0.2 * m} n={9} fill={c.accent} />
      <Bloom x={0.27 * m} y={0.04 * m} r={0.12 * m} n={7} fill={c.accent} op={0.85} />
      <Bloom x={0.02 * m} y={0.3 * m} r={0.11 * m} n={7} fill={c.accent} op={0.8} />
      <Bloom x={0.17 * m} y={0.2 * m} r={0.08 * m} n={6} fill="#fff" center={c.accent} op={0.9} />
    </g>)}
  </>),
  botanical: ({ W, H, m, c }) => (<>
    <rect width={W} height={H} fill={c.accent} fillOpacity=".06" />
    {[0, 1].map((k) => <g key={k} transform={k ? `translate(${W} 0) scale(-1 1)` : undefined}>
      <Branch x={0.04 * W} y={H + 10} r={4} s={H / 640} fill="#8FAE88" dark={c.accent} />
      <Branch x={0.12 * W} y={H + 30} r={-14} s={H / 900} fill="#8FAE88" dark={c.accent} />
      <Branch x={0} y={0.18 * H} r={118} s={m / 1100} fill="#8FAE88" dark={c.accent} />
      <Leaf x={0.02 * W} y={0.02 * H} r={40} s={m / 520} fill={c.accent} op={0.35} />
    </g>)}
    <g stroke={c.accent} strokeOpacity=".35" fill="none"><circle cx={W / 2} cy={H / 2} r={0.4 * m} strokeWidth="1.5" /><circle cx={W / 2} cy={H / 2} r={0.43 * m} strokeWidth="0.8" /></g>
  </>),
  modern: ({ W, H, m, c }) => (<>
    <circle cx={0.82 * W} cy={0.3 * H} r={0.46 * m} fill={c.accent} fillOpacity=".14" />
    <circle cx={0.82 * W} cy={0.3 * H} r={0.3 * m} fill={c.accent} fillOpacity=".12" />
    <circle cx={0.1 * W} cy={0.95 * H} r={0.34 * m} fill={c.ink} fillOpacity=".08" />
    <path d={`M0 ${0.72 * H}L${0.36 * W} ${H}H0Z`} fill={c.accent} fillOpacity=".9" />
    <rect x={0.06 * W} y={0.08 * H} width={0.012 * m} height={0.22 * m} fill={c.accent} />
    <g fill={c.accent} fillOpacity=".5">{Array.from({ length: 12 }, (_, i) => <circle key={i} cx={0.62 * W + (i % 4) * 0.03 * m} cy={0.78 * H + Math.floor(i / 4) * 0.03 * m} r={0.006 * m + 1.5} />)}</g>
  </>),
  classic: ({ W, H, m, c }) => {
    const i1 = 0.035 * m, i2 = 0.055 * m, fl = (x, y, sx, sy) => <g transform={`translate(${x} ${y}) scale(${sx} ${sy})`} fill="none" stroke={c.accent} strokeWidth="2.2"><path d="M0 0C0 70 20 120 90 130C50 100 40 60 90 0" /><path d="M14 14C14 60 30 90 70 100" strokeOpacity=".6" /><circle cx="104" cy="14" r="6" fill={c.accent} stroke="none" /><circle cx="14" cy="104" r="6" fill={c.accent} stroke="none" /></g>
    const k = m / 800
    return (<>
      <rect x={i1} y={i1} width={W - 2 * i1} height={H - 2 * i1} fill="none" stroke={c.accent} strokeWidth="3" />
      <rect x={i2} y={i2} width={W - 2 * i2} height={H - 2 * i2} fill="none" stroke={c.accent} strokeWidth="1" strokeOpacity=".7" />
      {fl(i2 + 8, i2 + 8, k, k)}{fl(W - i2 - 8, i2 + 8, -k, k)}{fl(i2 + 8, H - i2 - 8, k, -k)}{fl(W - i2 - 8, H - i2 - 8, -k, -k)}
    </>)
  },
  luxury: ({ W, H, m, c }) => (<>
    <defs><radialGradient id="lx-g" cx=".5" cy="1.1" r="1"><stop offset="0" stopColor={c.accent} stopOpacity=".38" /><stop offset=".6" stopColor={c.accent} stopOpacity="0" /></radialGradient></defs>
    <rect width={W} height={H} fill="url(#lx-g)" />
    <g stroke={c.accent} strokeOpacity=".4" strokeWidth="1.2">{Array.from({ length: 29 }, (_, i) => { const a = (Math.PI * (i + 1)) / 30; return <line key={i} x1={W / 2} y1={H * 1.04} x2={W / 2 + Math.cos(Math.PI + a) * W} y2={H * 1.04 + Math.sin(Math.PI + a) * W} /> })}</g>
    <g fill="none" stroke={c.accent} strokeWidth="2">{[0.2, 0.3, 0.4].map((r, i) => <path key={i} d={`M${W / 2 - r * m} ${H}V${H * 0.5 - r * 0.3 * m}A${r * m} ${r * m} 0 0 1 ${W / 2 + r * m} ${H * 0.5 - r * 0.3 * m}V${H}`} strokeOpacity={0.9 - i * 0.28} />)}</g>
    <rect x={0.025 * m} y={0.025 * m} width={W - 0.05 * m} height={H - 0.05 * m} fill="none" stroke={c.accent} strokeWidth="2" />
    <g fill={c.accent}>{[[0.025, 0.025], [1, 0.025], [0.025, 1], [1, 1]].map(([fx, fy], i) => <rect key={i} x={fx === 1 ? W - 0.025 * m - 9 : 0.025 * m - 9} y={fy === 1 ? H - 0.025 * m - 9 : 0.025 * m - 9} width="18" height="18" transform={`rotate(45 ${fx === 1 ? W - 0.025 * m : 0.025 * m} ${fy === 1 ? H - 0.025 * m : 0.025 * m})`} />)}</g>
  </>),
  minimalist: ({ W, H, m, c }) => (<>
    <g fill="none" stroke={c.accent} strokeWidth="1.5">{[0.2, 0.3, 0.4].map((r, i) => <circle key={i} cx={W / 2} cy={H / 2} r={r * m} strokeOpacity={0.55 - i * 0.14} />)}</g>
    <g stroke={c.ink} strokeOpacity=".25" strokeWidth="1.2"><line x1={W / 2} y1="0" x2={W / 2} y2={0.12 * H} /><line x1={W / 2} y1={H} x2={W / 2} y2={0.88 * H} /></g>
    <circle cx={W / 2} cy={0.12 * H} r="5" fill={c.accent} /><circle cx={W / 2} cy={0.88 * H} r="5" fill={c.accent} />
  </>),
}

/** Full illustrated backdrop. Renders a portrait version for narrow containers and a landscape one for wide ones. */
export function Backdrop({ id, bg, ink, accent, className = '', portraitOnly = false }) {
  const draw = ART[id] ?? ART.classic
  const c = { bg, ink, accent }
  const one = (W, H, cls) => <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={`absolute inset-0 h-full w-full ${cls}`} aria-hidden="true" focusable="false"><rect width={W} height={H} fill={bg} />{draw({ W, H, m: Math.min(W, H), c })}</svg>
  return <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">{one(900, 1200, portraitOnly ? '' : '@3xl:hidden')}{!portraitOnly && one(1600, 900, 'hidden @3xl:block')}</div>
}

/** Small ornamental divider (line · ornament · line). */
export function Ornament({ id, accent, className = '' }) {
  const leafy = id === 'floral' || id === 'botanical'
  return (
    <svg viewBox="0 0 160 16" className={`mx-auto h-4 w-40 ${className}`} fill="none" stroke={accent} strokeWidth="1.2" aria-hidden="true">
      <path d="M0 8H62M98 8H160" strokeOpacity=".7" />
      {id === 'minimalist' ? <circle cx="80" cy="8" r="2.6" fill={accent} stroke="none" />
        : leafy ? <g fill={accent} fillOpacity=".8" stroke="none"><path d="M80 8C74 0 66 2 64 8C70 14 76 14 80 8Z" /><path d="M80 8C86 0 94 2 96 8C90 14 84 14 80 8Z" /></g>
          : <g><path d="M80 1L87 8L80 15L73 8Z" fill={accent} fillOpacity=".85" stroke="none" /><path d="M66 8H73M87 8H94" /></g>}
    </svg>
  )
}

/** Gently falling petals / sparkles drawn with CSS. */
export function Drift({ id, accent }) {
  const kind = id === 'luxury' ? 'spark' : id === 'floral' || id === 'botanical' ? 'petal' : null
  if (!kind) return null
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => <span key={i} className={`ea-drift ea-drift-${kind}`} style={{ left: `${(i * 8.3 + 4) % 100}%`, animationDelay: `${-i * 1.7}s`, animationDuration: `${11 + (i % 5) * 2.2}s`, background: kind === 'spark' ? GOLD : accent, '--s': `${0.6 + (i % 4) * 0.25}` }} />)}
    </div>
  )
}
