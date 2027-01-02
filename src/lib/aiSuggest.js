// Memory notes the couple can save in one click, built only from their own wedding profile (no AI guessing).
// A note is hidden once something equivalent is already saved, so the list shrinks as they save.
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
const peso = (n) => `₱${Number(n).toLocaleString('en-PH', { maximumFractionDigits: 0 })}`

export const SUGGEST_PROMPT = 'Please review what we have discussed and our wedding profile. Suggest up to three short notes worth remembering (for example our theme, colours, style, must-haves or budget priorities) using your save-to-memory tool, and skip anything already saved. Tell me what you suggested.'

/** @returns {{ key: string, label: string, content: string }[]} `content` always contains the value it was built from. */
export function profileSuggestions(wedding, memory = []) {
  if (!wedding) return []
  const saved = (memory ?? []).map((m) => norm(m.content))
  const isSaved = (needle) => { const n = norm(needle); return n !== '' && saved.some((s) => s.includes(n)) }
  const out = []
  const add = (key, label, value, content) => { if (value && !isSaved(value)) out.push({ key, label, content }) }

  const style = String(wedding.wedding_style ?? '').trim()
  add('style', 'Wedding style', style, `Our wedding style is ${style}.`)
  const venue = String(wedding.venue ?? '').trim()
  add('venue', 'Venue', venue, `Our wedding venue is ${venue}.`)
  const guests = Number(wedding.estimated_guests)
  add('guests', 'Guest count', guests > 0 ? String(guests) : '', `We are planning for about ${guests} guests.`)
  const budget = Number(wedding.total_budget)
  add('budget', 'Total budget', budget > 0 ? peso(budget) : '', `Our total wedding budget is ${peso(budget)}.`)
  return out
}
