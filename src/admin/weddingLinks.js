// The public addresses for one wedding's invitation. Pure, so it can be tested without a browser.
// A wedding only answers on these addresses once its invitation is published.
export function inviteLinks(origin, slug) {
  if (!slug) return null
  const base = `${String(origin || '').replace(/\/+$/, '')}/w/${slug}`
  return { invitation: base, rsvp: `${base}/rsvp` }
}

/** "12 of 40" style progress, safe for empty totals. */
export function ratio(done, total) {
  const d = Number(done) || 0
  const t = Number(total) || 0
  return t > 0 ? `${d} of ${t}` : '—'
}

/** Whole-number percentage, 0 when there is nothing to measure. */
export function percent(done, total) {
  const d = Number(done) || 0
  const t = Number(total) || 0
  return t > 0 ? Math.round((d / t) * 100) : 0
}
