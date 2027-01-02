import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((message, kind = 'ok') => {
    const id = Math.random()
    setItems((x) => [...x, { id, message, kind }])
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] space-y-2" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} role={i.kind === 'error' ? 'alert' : 'status'} className={`max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${i.kind === 'error' ? 'border-clay/40 bg-warm text-clay' : 'border-forest/20 bg-warm text-forest'}`}>{i.message}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="font-display text-3xl font-semibold text-forest">{title}</h1>{subtitle && <p className="mt-1 text-sm text-forest/70">{subtitle}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  )
}

export const Card = ({ title, action, children, className = '' }) => (
  <section className={`rounded-2xl border border-line bg-warm p-5 shadow-[0_1px_2px_rgba(16,47,38,0.04)] ${className}`}>
    {(title || action) && <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-xl font-semibold text-forest">{title}</h2>{action}</div>}
    {children}
  </section>
)

export const StatCard = ({ label, value, hint }) => (
  <div className="rounded-2xl border border-line bg-warm p-4 shadow-[0_1px_2px_rgba(16,47,38,0.04)]">
    <p className="text-xs font-medium text-forest/65">{label}</p>
    <p className="mt-1 font-display text-3xl font-semibold text-forest">{value}</p>
    {hint && <p className="mt-0.5 text-xs text-forest/50">{hint}</p>}
  </div>
)

const TONES = { green: 'bg-sage text-forest', gold: 'bg-gold/20 text-golddeep', red: 'bg-clay/15 text-clay', gray: 'bg-line text-forest/70' }
const STATUS_TONE = { new: 'gold', replied: 'green', active: 'green', paid: 'green', published: 'green', resolved: 'green', trialing: 'gold', pending: 'gold', open: 'gold', medium: 'gold', past_due: 'red', failed: 'red', suspended: 'red', high: 'red', expired: 'gray', cancelled: 'gray', closed: 'gray', refunded: 'gray', low: 'gray', archived: 'gray' }
export const Badge = ({ children, tone }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${TONES[tone ?? STATUS_TONE[String(children).toLowerCase().replace(' ', '_')] ?? 'gray']}`}>{String(children).replace('_', ' ')}</span>

export const Btn = ({ variant = 'primary', className = '', ...p }) => (
  <button type="button" {...p} className={`rounded-md px-3.5 py-2 text-sm font-semibold transition disabled:opacity-50 ${variant === 'primary' ? 'bg-forest text-warm hover:bg-deep' : variant === 'danger' ? 'bg-clay text-warm hover:opacity-90' : 'border border-line bg-warm text-forest hover:border-forest'} ${className}`} />
)

export const Loading = () => <div className="space-y-2" role="status" aria-label="Loading">{[0, 1, 2, 3].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-line/60" />)}</div>
export const ErrorBox = ({ error, onRetry }) => (
  <div role="alert" className="rounded-lg border border-clay/30 bg-clay/5 p-4 text-sm text-forest">
    <p className="font-semibold">Something went wrong.</p><p className="mt-1 text-forest/75">{error?.message ?? String(error)}</p>
    {/forbidden|permission|42501/i.test(error?.message ?? '') && <p className="mt-1 text-forest/75">Your account may not be a Super Admin, or migration 003 hasn&rsquo;t been run.</p>}
    {/database update/i.test(error?.message ?? '') && <p className="mt-1 text-forest/75">Open <b>System check</b> in the sidebar to see every update that is missing.</p>}
    {onRetry && <Btn variant="ghost" className="mt-3" onClick={onRetry}>Try again</Btn>}
  </div>
)
export const Empty = ({ children }) => <p className="rounded-lg border border-dashed border-line py-10 text-center text-sm text-forest/60">{children}</p>

export function Modal({ title, onClose, children, wide }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-deep/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border border-line bg-ivory p-6 shadow-2xl ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
        <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-2xl font-semibold text-forest">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="text-xl text-forest/60 hover:text-forest">×</button></div>
        {children}
      </div>
    </div>
  )
}

export function Confirm({ title, message, confirmLabel = 'Confirm', danger, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-forest/80">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn variant={danger ? 'danger' : 'primary'} disabled={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false) }}>{busy ? 'Working…' : confirmLabel}</Btn>
      </div>
    </Modal>
  )
}

const inputCls = 'mt-1 w-full rounded-md border border-line bg-warm px-3 py-2 text-sm text-forest focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/30'
/** Generic field: text | number | textarea | select | checkbox | date | lines (one item per line) | json */
export function FormField({ f, value, onChange }) {
  const id = `f-${f.name}`
  if (f.readonly) return <div><p className="text-sm font-medium text-forest">{f.label}</p><p className="mt-1 whitespace-pre-wrap rounded-md bg-sage/40 p-3 text-sm text-forest">{String(value ?? '') || '—'}</p></div>
  if (f.type === 'file')
    return <div><label htmlFor={id} className="text-sm font-medium text-forest">{f.label}</label><input id={id} type="file" accept={f.accept ?? 'image/*,application/pdf'} onChange={(e) => onChange(e.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm text-forest file:mr-3 file:rounded-md file:border-0 file:bg-sage file:px-3 file:py-2 file:text-sm file:font-semibold" />{f.help && <p className="mt-1 text-xs text-forest/55">{f.help}</p>}</div>
  if (f.type === 'checkbox')
    return <label className="flex items-center gap-2 text-sm text-forest"><input id={id} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-forest" />{f.label}</label>
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-forest">{f.label}</label>
      {f.type === 'textarea' || f.type === 'lines' || f.type === 'json' ? (
        <textarea id={id} rows={f.rows ?? 4} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={`${inputCls} font-mono text-xs`} />
      ) : f.type === 'select' ? (
        <select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={inputCls}>
          {f.allowEmpty && <option value="">—</option>}
          {f.options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
        </select>
      ) : (
        <input id={id} type={f.type ?? 'text'} step={f.step} required={f.required} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={inputCls} />
      )}
      {f.help && <p className="mt-1 text-xs text-forest/55">{f.help}</p>}
    </div>
  )
}
