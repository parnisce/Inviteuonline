// Custom Design: a free-form card the couple lays out themselves (text, photos, shapes).
// Stored as plain JSON in wedding_websites.content.custom_design, so no database change is needed.
// Positions are percentages of the card and font sizes are percentages of the card width, so a design
// looks the same on a phone, a tablet and a 1440px desktop. Everything read back is clamped and
// whitelisted by normalizeDesign(), because the stored JSON is user-editable and shown to guests.
import { format } from 'date-fns'

export const MAX_LAYERS = 60

export const RATIOS = {
  '3:4': { label: 'Portrait (3:4)', w: 3, h: 4 },
  '4:5': { label: 'Portrait (4:5)', w: 4, h: 5 },
  '5:7': { label: 'Classic card (5:7)', w: 5, h: 7 },
  '9:16': { label: 'Tall story (9:16)', w: 9, h: 16 },
  '1:1': { label: 'Square (1:1)', w: 1, h: 1 },
}

export const FONTS = {
  serif: { label: 'Cormorant (elegant serif)', css: "'Cormorant Garamond', Georgia, serif" },
  playfair: { label: 'Playfair Display', css: "'Playfair Display', Georgia, serif" },
  lora: { label: 'Lora', css: "'Lora', Georgia, serif" },
  cinzel: { label: 'Cinzel (capitals)', css: "'Cinzel', Georgia, serif" },
  sans: { label: 'Inter (clean sans)', css: "'Inter', system-ui, sans-serif" },
  montserrat: { label: 'Montserrat', css: "'Montserrat', system-ui, sans-serif" },
  script: { label: 'Great Vibes (script)', css: "'Great Vibes', cursive" },
  allura: { label: 'Allura (script)', css: "'Allura', cursive" },
  dancing: { label: 'Dancing Script', css: "'Dancing Script', cursive" },
  parisienne: { label: 'Parisienne (script)', css: "'Parisienne', cursive" },
}

export const SHAPES = { rect: 'Rectangle', circle: 'Circle', frame: 'Frame', line: 'Line', heart: 'Heart', arch: 'Arch', diamond: 'Diamond' }
export const ANIMS = { none: 'No animation', fade: 'Fade in', rise: 'Rise up', zoom: 'Zoom in' }
export const SWATCHES = ['#FFFFFF', '#FBF8F3', '#F3E9DC', '#E6EDE2', '#F4D9D6', '#C5A15B', '#B8976B', '#C98A86', '#A31D2E', '#6B1F2E', '#5E8A5A', '#1F3A25', '#102F26', '#1F3A63', '#2B2B2B', '#000000']

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const num = (v, d, lo, hi) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? clamp(n, lo, hi) : d }
const col = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v) ? v : d)
const oneOf = (v, list, d) => (list.includes(v) ? v : d)
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')
export const uid = () => Math.random().toString(36).slice(2, 9)

/** Safe, fully-populated layer from untrusted JSON; null when it is not a usable layer. */
export function normalizeLayer(raw) {
  if (!raw || typeof raw !== 'object') return null
  const type = oneOf(raw.type, ['text', 'image', 'shape'], null)
  if (!type) return null
  const base = {
    id: str(raw.id, 24) || uid(), type,
    x: num(raw.x, 10, -50, 150), y: num(raw.y, 10, -50, 150), w: num(raw.w, 40, 1, 200), h: num(raw.h, 20, 0.2, 200),
    rot: num(raw.rot, 0, -360, 360), opacity: num(raw.opacity, 1, 0, 1), anim: oneOf(raw.anim, Object.keys(ANIMS), 'none'), locked: !!raw.locked,
  }
  if (type === 'text') return { ...base, text: str(raw.text, 600), font: oneOf(raw.font, Object.keys(FONTS), 'serif'), size: num(raw.size, 6, 1, 40), color: col(raw.color, '#2B2B2B'), weight: oneOf(Number(raw.weight), [300, 400, 500, 600, 700], 500), italic: !!raw.italic, caps: !!raw.caps, align: oneOf(raw.align, ['left', 'center', 'right'], 'center'), ls: num(raw.ls, 0, -5, 60), lh: num(raw.lh, 1.15, 0.8, 2.5), shadow: !!raw.shadow }
  if (type === 'image') return { ...base, src: str(raw.src, 400), fit: oneOf(raw.fit, ['cover', 'contain'], 'cover'), radius: num(raw.radius, 0, 0, 50), sw: num(raw.sw, 0, 0, 3), stroke: col(raw.stroke, '#FFFFFF') }
  return { ...base, kind: oneOf(raw.kind, Object.keys(SHAPES), 'rect'), fill: raw.fill === '' ? '' : col(raw.fill, '#C5A15B'), stroke: raw.stroke === '' ? '' : col(raw.stroke, ''), sw: num(raw.sw, 0, 0, 3), radius: num(raw.radius, 0, 0, 50) }
}

/** Safe design from untrusted JSON, or null when there is none (so callers can fall back to a starter). */
export function normalizeDesign(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.layers)) return null
  const bg = raw.bg && typeof raw.bg === 'object' ? raw.bg : {}
  return {
    v: 1,
    ratio: oneOf(raw.ratio, Object.keys(RATIOS), '3:4'),
    bg: { color: col(bg.color, '#FBF8F3'), image: str(bg.image, 400), overlay: num(bg.overlay, 0, 0, 0.85) },
    layers: raw.layers.slice(0, MAX_LAYERS).map(normalizeLayer).filter(Boolean),
  }
}

export const newText = (p = {}) => normalizeLayer({ type: 'text', id: uid(), text: 'Your text', x: 10, y: 40, w: 80, size: 6, ...p })
export const newShape = (kind, p = {}) => {
  const d = { rect: { w: 30, h: 15, fill: '#C5A15B' }, circle: { w: 22, h: 16.5, fill: '#C5A15B' }, frame: { w: 80, h: 60, fill: '', stroke: '#C5A15B', sw: 0.5 }, line: { w: 40, h: 0.3, fill: '#C5A15B' }, heart: { w: 14, h: 11, fill: '#C98A86' }, arch: { w: 40, h: 50, fill: '#E6EDE2' }, diamond: { w: 12, h: 9, fill: '#C5A15B' } }[kind] ?? {}
  return normalizeLayer({ type: 'shape', id: uid(), kind, x: 50 - (d.w ?? 30) / 2, y: 40, ...d, ...p })
}
export const newImage = (src, p = {}) => normalizeLayer({ type: 'image', id: uid(), src, x: 20, y: 20, w: 60, h: 45, ...p })

/** Starting layouts. `info` carries the couple's own details so the first draft already reads right. */
export function starterDesign(kind, info = {}, theme = {}) {
  const couple = info.couple || 'Olivia & James'
  const when = info.date ? (() => { try { return format(new Date(`${info.date}T00:00:00`), 'MMMM d, yyyy') } catch { return '' } })() : (info.dateText || 'May 2, 2027')
  const venue = info.venue || ''
  const ink = theme.ink || '#2B2B2B', gold = theme.accent || '#B8976B'
  const T = (p) => newText({ color: ink, ...p })
  if (kind === 'blank') return normalizeDesign({ ratio: '3:4', bg: { color: '#FBF8F3' }, layers: [] })
  if (kind === 'minimal') return normalizeDesign({ ratio: '3:4', bg: { color: '#FFFFFF' }, layers: [
    T({ text: 'We are getting married', y: 14, size: 3.2, caps: true, ls: 30, weight: 500 }),
    T({ text: couple, font: 'cinzel', y: 30, size: 8.5, caps: true, ls: 8, weight: 600 }),
    newShape('line', { x: 40, y: 56, w: 20, h: 0.15, fill: gold }),
    T({ text: when, font: 'sans', y: 62, size: 3.4, caps: true, ls: 25, weight: 500 }),
    T({ text: venue, font: 'sans', y: 69, size: 3, ls: 10, weight: 400, color: '#6B6B6B' }),
  ] })
  if (kind === 'photo') return normalizeDesign({ ratio: '3:4', bg: { color: '#102F26', overlay: 0.35 }, layers: [
    newImage('', { x: 0, y: 0, w: 100, h: 100, locked: false }),
    T({ text: 'The wedding of', y: 22, size: 3.6, color: '#F8F5EE', caps: true, ls: 30, shadow: true }),
    T({ text: couple, font: 'script', y: 30, size: 15, color: '#FFFFFF', weight: 400, shadow: true }),
    T({ text: when, font: 'sans', y: 78, size: 3.6, color: '#F8F5EE', caps: true, ls: 25, shadow: true }),
    T({ text: venue, font: 'serif', y: 85, size: 4.4, color: '#E9D5A6', italic: true, shadow: true }),
  ] })
  return normalizeDesign({ ratio: '3:4', bg: { color: '#FBF8F3' }, layers: [
    newShape('frame', { x: 5, y: 4, w: 90, h: 92, stroke: gold, sw: 0.4 }),
    newShape('frame', { x: 7, y: 5.8, w: 86, h: 88.4, stroke: gold, sw: 0.15 }),
    T({ text: 'The wedding of', y: 16, size: 3.6, caps: true, ls: 30, weight: 500 }),
    T({ text: couple, font: 'script', y: 24, size: 14, weight: 400 }),
    newShape('heart', { x: 46, y: 53, w: 8, h: 6.3, fill: gold }),
    T({ text: when, font: 'sans', y: 66, size: 3.8, caps: true, ls: 25, weight: 600 }),
    T({ text: venue, font: 'serif', y: 73, size: 5, italic: true, weight: 500 }),
    T({ text: 'Together with their families', font: 'serif', y: 83, size: 3.8, italic: true, weight: 500, color: '#6B6B6B' }),
  ] })
}

export const STARTERS = { classic: 'Classic frame', minimal: 'Clean & modern', photo: 'Photo cover', blank: 'Blank card' }

/** Snap a box (percent units) so its centre lands on the card's centre lines. */
export function snapCentre(x, y, w, h, tol = 1.4) {
  let sx = x, sy = y, gx = false, gy = false
  if (Math.abs(x + w / 2 - 50) < tol) { sx = 50 - w / 2; gx = true }
  if (Math.abs(y + h / 2 - 50) < tol) { sy = 50 - h / 2; gy = true }
  return { x: sx, y: sy, gx, gy }
}

/** Resize in the layer's own (rotated) axes, keeping the top-left corner where it is on screen. All values in px. */
export function resizeKeepCorner({ x, y, w, h, rot }, dw, dh) {
  const a = (rot * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a)
  const cx = x + w / 2, cy = y + h / 2
  const nwx = cx + (-w / 2) * cos - (-h / 2) * sin, nwy = cy + (-w / 2) * sin + (-h / 2) * cos // top-left corner, on screen
  const w2 = w + dw, h2 = h + dh
  const cx2 = nwx - ((-w2 / 2) * cos - (-h2 / 2) * sin), cy2 = nwy - ((-w2 / 2) * sin + (-h2 / 2) * cos)
  return { x: cx2 - w2 / 2, y: cy2 - h2 / 2, w: w2, h: h2 }
}
