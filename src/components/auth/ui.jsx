export function Spinner() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 animate-spin" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" /></svg>
  )
}

export function SubmitButton({ busy, busyText, children }) {
  return (
    <button type="submit" disabled={busy} aria-busy={busy} className="flex w-full items-center justify-center gap-2 rounded-md bg-forest px-6 py-3.5 text-sm font-semibold text-warm transition hover:bg-deep disabled:opacity-60">
      {busy ? (<><Spinner />{busyText}</>) : children}
    </button>
  )
}

export function Banner({ kind = 'error', children }) {
  if (!children) return null
  const tone = kind === 'error' ? 'border-clay/30 bg-clay/5' : 'border-forest/30 bg-sage/60'
  return <p role={kind === 'error' ? 'alert' : 'status'} className={`rounded-md border px-4 py-3 text-sm font-medium text-forest ${tone}`}>{children}</p>
}

export function SocialButtons({ onProvider, enabled, busy }) {
  const items = [['google', 'Continue with Google'], ['apple', 'Continue with Apple']].filter(([k]) => enabled[k])
  if (!items.length) return null
  return (
    <>
      <div className="flex items-center gap-3 text-xs text-forest/60"><span className="h-px flex-1 bg-line" />or continue with<span className="h-px flex-1 bg-line" /></div>
      <div className="space-y-2.5">
        {items.map(([k, label]) => (
          <button key={k} type="button" disabled={busy} onClick={() => onProvider(k)} className="w-full rounded-md border border-line bg-warm px-4 py-3 text-sm font-medium text-forest transition hover:border-forest disabled:opacity-60">{label}</button>
        ))}
      </div>
    </>
  )
}
