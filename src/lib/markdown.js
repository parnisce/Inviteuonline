// A small, safe reader for the light formatting the AI assistants write: **bold**, *italic*, `code`, paragraphs,
// bullet and numbered lists (nested), simple headings and rules.
//
// It returns plain data (no HTML), which the Markdown component turns into React elements. Nothing here can produce markup,
// so text that came from a vendor note or a guest message can not inject HTML, scripts or clickable links. Links are
// deliberately shown as text with their address in brackets rather than as anchors.

const MAX_INLINE_DEPTH = 3
const MAX_LIST_DEPTH = 3

const nextWordChar = (s, i) => /[\p{L}\p{N}]/u.test(s[i] ?? '')
const RULES = [
  { re: /`([^`\n]+)`/g, build: (m) => ({ t: 'code', v: m[1] }) },
  { re: /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, build: (m) => ({ t: 'text', v: `${m[1]} (${m[2]})` }) },
  { re: /\*\*(\S|\S[\s\S]*?\S)\*\*/g, build: (m, d) => ({ t: 'b', c: parseInline(m[1], d + 1) }) },
  { re: /__(\S|\S[\s\S]*?\S)__/g, build: (m, d) => ({ t: 'b', c: parseInline(m[1], d + 1) }), ok: (s, i, len) => !nextWordChar(s, i - 1) && !nextWordChar(s, i + len) },
  { re: /\*([^\s*]|[^\s*][^*\n]*?[^\s*])\*/g, build: (m, d) => ({ t: 'i', c: parseInline(m[1], d + 1) }), ok: (s, i, len) => s[i - 1] !== '*' && s[i + len] !== '*' && !nextWordChar(s, i - 1) && !nextWordChar(s, i + len) },
  { re: /_([^\s_]|[^\s_][^_\n]*?[^\s_])_/g, build: (m, d) => ({ t: 'i', c: parseInline(m[1], d + 1) }), ok: (s, i, len) => !nextWordChar(s, i - 1) && !nextWordChar(s, i + len) },
]

function findNext(rule, s, from) {
  const re = rule.re
  re.lastIndex = from
  let m
  while ((m = re.exec(s))) {
    if (!rule.ok || rule.ok(s, m.index, m[0].length)) return m
    re.lastIndex = m.index + 1
  }
  return null
}

/** Inline text → nodes: { t: 'text'|'b'|'i'|'code'|'br', ... }. An unclosed marker stays as literal text. */
export function parseInline(src, depth = 0) {
  const s = String(src ?? '')
  if (depth > MAX_INLINE_DEPTH) return s ? [{ t: 'text', v: s }] : []
  const out = []
  let pos = 0
  while (pos < s.length) {
    let best = null, bestRule = null
    for (const rule of RULES) {
      const m = findNext(rule, s, pos)
      if (m && (!best || m.index < best.index)) { best = m; bestRule = rule }
    }
    if (!best) break
    if (best.index > pos) out.push({ t: 'text', v: s.slice(pos, best.index) })
    out.push(bestRule.build(best, depth))
    pos = best.index + best[0].length
  }
  if (pos < s.length) out.push({ t: 'text', v: s.slice(pos) })
  return out
}

const LIST_LINE = /^(\s*)([-*•]|\d{1,3}[.)])\s+(.*)$/
const RULE_LINE = /^\s*([-*_])(\s*\1){2,}\s*$/
const HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/

function lines2inline(lines) {
  const out = []
  lines.forEach((l, i) => { if (i) out.push({ t: 'br' }); out.push(...parseInline(l.trim())) })
  return out
}

function buildList(items) {
  const make = (it) => ({ type: 'list', ordered: it.ordered, start: it.start, items: [] })
  const root = make(items[0])
  const stack = [{ indent: items[0].indent, list: root }]
  for (const it of items) {
    while (stack.length > 1 && it.indent < stack.at(-1).indent) stack.pop()
    let top = stack.at(-1)
    if (it.indent > top.indent + 1 && top.list.items.length && stack.length < MAX_LIST_DEPTH) {
      const nested = make(it)
      top.list.items.at(-1).children.push(nested)
      top = { indent: it.indent, list: nested }
      stack.push(top)
    }
    top.list.items.push({ inline: lines2inline(it.lines), children: [] })
  }
  return root
}

/** Text → blocks: { type: 'p'|'h'|'list'|'hr', ... }. */
export function parseMarkdown(src) {
  const lines = String(src ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let para = []
  const flush = () => { if (para.length) { blocks.push({ type: 'p', inline: lines2inline(para) }); para = [] } }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) { flush(); continue }
    if (RULE_LINE.test(line)) { flush(); blocks.push({ type: 'hr' }); continue }
    const h = HEADING.exec(line)
    if (h) { flush(); blocks.push({ type: 'h', inline: parseInline(h[1]) }); continue }
    if (!LIST_LINE.test(line)) { para.push(line); continue }
    flush()
    const items = []
    for (; i < lines.length; i++) {
      const l = lines[i]
      const m = LIST_LINE.exec(l)
      if (m && !RULE_LINE.test(l)) {
        const ordered = /\d/.test(m[2])
        items.push({ indent: m[1].replace(/\t/g, '  ').length, ordered, start: ordered ? parseInt(m[2], 10) : undefined, lines: [m[3]] })
        continue
      }
      if (!l.trim()) {   // a blank line keeps the list going only if another list line follows
        let j = i + 1
        while (j < lines.length && !lines[j].trim()) j++
        if (j < lines.length && LIST_LINE.test(lines[j]) && !RULE_LINE.test(lines[j])) { i = j - 1; continue }
        break
      }
      if (/^\s{2,}\S/.test(l) && items.length) { items.at(-1).lines.push(l); continue }   // an indented line continues the item above
      break
    }
    i--   // the outer loop moves on to the line that ended the list
    blocks.push(buildList(items))
  }
  flush()
  return blocks
}
