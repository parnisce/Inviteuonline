import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import useSession from '@/lib/useSession'
import { supabase } from '@/lib/supabase'
import { callFunction, fnError, PAYMENT_PROVIDERS } from '@/lib/fn'
import useAsync, { unwrap } from '@/admin/useAsync'
import DataTable from '@/admin/DataTable'
import { Badge, Btn, Card, Confirm, Empty, PageHeader, StatCard, useToast } from '@/admin/ui'
import { dateFmt, peso } from '@/admin/fmt'
import { usePlans } from '@/components/landing/Pricing'
import { useWedding } from '../WeddingContext'
import { friendlyDbError } from '../lib'

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
function openInvoice(p, user, wedding, planName) {
  const html = `<!doctype html><meta charset="utf-8"><title>Invoice ${esc(p.invoice_number)}</title><style>body{font:14px Helvetica,Arial,sans-serif;color:#102F26;max-width:640px;margin:40px auto;padding:0 20px}h1{font:600 30px Georgia,serif;margin:0}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{padding:10px 0;border-bottom:1px solid #E6E0D5;text-align:left}td:last-child,th:last-child{text-align:right}.m{color:#5b6b64}@media print{button{display:none}}</style>
<h1>EverAfter</h1><p class="m">Invoice ${esc(p.invoice_number)} · ${esc(dateFmt(p.paid_at || p.created_at))}</p>
<p><b>Billed to</b><br>${esc(user?.user_metadata?.full_name || '')}<br>${esc(user?.email)}<br>${esc(wedding?.couple_name)}</p>
<table><tr><th>Description</th><th>Amount</th></tr><tr><td>EverAfter ${esc(planName || p.plan_id || 'subscription')} — ${esc(p.billing_period || '')} billing</td><td>${esc(peso(p.amount))}</td></tr><tr><td><b>Total paid</b></td><td><b>${esc(peso(p.amount))}</b></td></tr></table>
<p class="m">Payment method: ${esc(p.provider)} · Status: ${esc(p.status)}</p><button onclick="print()">Print / Save as PDF</button>`
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export default function Subscription() {
  const { wedding: w, ent, isOwner, reload: reloadW } = useWedding()
  const { user } = useSession()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const { plans } = usePlans()
  const [billing, setBilling] = useState(ent?.billing_period === 'annual' ? 'annual' : 'monthly')
  const [promo, setPromo] = useState({ code: '', pct: 0, applied: '' })
  const [provider, setProvider] = useState(PAYMENT_PROVIDERS[0] ?? '')
  const [busy, setBusy] = useState('')
  const [cancel, setCancel] = useState(false)
  const { data, reload } = useAsync(async () => {
    const [g, p] = await Promise.all([supabase.from('guests').select('id', { count: 'exact', head: true }).eq('wedding_id', w.id), supabase.from('payments').select('*').order('created_at', { ascending: false })])
    return { guests: g.count ?? 0, payments: unwrap(p) }
  }, [w.id])

  // Returning from the payment page: the webhook activates the plan within moments, so poll briefly.
  const paid = params.get('paid')
  useEffect(() => {
    if (paid !== '1') return
    let n = 0; const t = setInterval(() => { reloadW(); reload(); if (++n >= 6) clearInterval(t) }, 5000)
    return () => clearInterval(t)
  }, [paid]) // eslint-disable-line react-hooks/exhaustive-deps

  const price = (p) => { const base = billing === 'annual' ? p.annual_price : p.monthly_price; return base == null ? null : Math.round(Number(base) * (100 - promo.pct)) / 100 }
  const applyPromo = async () => {
    const code = promo.code.trim(); if (!code) return setPromo({ code: '', pct: 0, applied: '' })
    const { data: pct, error } = await supabase.rpc('validate_promo', { p_code: code, p_plan: ent?.plan_id ?? '' })
    if (error) return toast(friendlyDbError(error), 'error')
    if (!pct) { setPromo({ ...promo, pct: 0, applied: '' }); return toast('That code isn’t valid.', 'error') }
    setPromo({ ...promo, pct, applied: code }); toast(`${pct}% discount applied.`)
  }
  const checkout = async (plan) => {
    setBusy(plan.id)
    const { data: r, error } = await callFunction('create-checkout', { plan: plan.id, billing, provider, promo: promo.applied || undefined })
    if (error || !r?.url) { setBusy(''); return toast(fnError(error), 'error') }
    window.location.assign(r.url)   // hosted payment page (Xendit / Stripe)
  }
  const request = async (plan) => {
    const { error } = await supabase.from('support_tickets').insert({ user_id: user.id, subject: `Plan change request: ${plan.name}`, body: `Please move my wedding (${w.couple_name}) to the ${plan.name} plan (${billing}).`, priority: 'medium' })
    if (error) toast(friendlyDbError(error), 'error'); else toast('Request sent. We’ll be in touch shortly.')
  }
  const doCancel = async () => {
    const { error } = await callFunction('cancel-subscription', {})
    if (error) toast(fnError(error), 'error'); else toast('Subscription cancelled. Your data is kept.')
    setCancel(false); reloadW(); reload()
  }
  const left = ent?.status === 'trialing' && ent.trial_ends_at ? Math.max(0, Math.ceil((new Date(ent.trial_ends_at) - Date.now()) / 864e5)) : null
  const planName = (id) => plans.find((p) => p.id === id)?.name

  return (
    <div className="space-y-6">
      <PageHeader title="Subscription" subtitle="Your plan, usage and billing history." />
      {paid === '1' && <div role="status" className="flex items-start justify-between gap-3 rounded-lg border border-forest/20 bg-sage px-4 py-3 text-sm text-forest"><span>Thank you! We’re confirming your payment — your plan updates automatically within a minute.</span><button type="button" className="underline" onClick={() => setParams({})}>Dismiss</button></div>}
      {paid === '0' && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-clay/40 bg-clay/10 px-4 py-3 text-sm text-forest"><span>The payment wasn’t completed. You haven’t been charged.</span><button type="button" className="underline" onClick={() => setParams({})}>Dismiss</button></div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Current plan" value={ent?.plan_name ?? '—'} hint={`${ent?.billing_period ?? ''} billing`} />
        <div className="rounded-xl border border-line bg-warm p-4"><p className="text-xs font-medium text-forest/65">Status</p><div className="mt-2"><Badge>{ent?.status ?? 'none'}</Badge></div><p className="mt-1 text-xs text-forest/50">{left != null ? `${left} trial day(s) left` : ent?.status === 'past_due' && ent.grace_until ? `Pay by ${dateFmt(ent.grace_until)}` : ent?.current_period_end ? `Renews ${dateFmt(ent.current_period_end)}` : ''}</p></div>
        <StatCard label="Guests used" value={ent?.guest_limit ? `${data?.guests ?? 0} / ${ent.guest_limit}` : `${data?.guests ?? 0} / ∞`} />
        <StatCard label="Storage limit" value={ent?.storage_limit_mb ? `${ent.storage_limit_mb} MB` : '∞'} hint={`${((w.storage_bytes ?? 0) / 1048576).toFixed(1)} MB used`} />
      </div>
      <Card title="Plans">
        <div className="mb-4 flex flex-wrap items-end gap-4">
          <div role="group" aria-label="Billing period" className="inline-flex rounded-full border border-line bg-ivory p-1 text-sm">{['monthly', 'annual'].map((b) => <button key={b} type="button" aria-pressed={billing === b} onClick={() => setBilling(b)} className={`rounded-full px-4 py-1.5 capitalize ${billing === b ? 'bg-forest font-semibold text-warm' : 'text-forest'}`}>{b}</button>)}</div>
          {isOwner && PAYMENT_PROVIDERS.length > 0 && <>
            <div className="flex items-end gap-2"><div><label htmlFor="promo" className="block text-xs font-medium text-forest/70">Promo code</label><input id="promo" value={promo.code} onChange={(e) => setPromo({ code: e.target.value, pct: 0, applied: '' })} className="w-40 rounded-md border border-line bg-warm px-3 py-1.5 text-sm uppercase" autoComplete="off" /></div><Btn variant="ghost" className="!py-1.5 text-xs" onClick={applyPromo}>Apply</Btn></div>
            {PAYMENT_PROVIDERS.length > 1 && <div><label htmlFor="prov" className="block text-xs font-medium text-forest/70">Pay with</label><select id="prov" value={provider} onChange={(e) => setProvider(e.target.value)} className="rounded-md border border-line bg-warm px-3 py-1.5 text-sm">{PAYMENT_PROVIDERS.map((p) => <option key={p} value={p}>{p === 'xendit' ? 'Xendit (GCash, cards, bank…)' : 'Card (Stripe)'}</option>)}</select></div>}</>}
        </div>
        <div className="grid gap-4 md:grid-cols-3">{plans.map((p) => { const amt = price(p); return (
          <div key={p.id} className={`rounded-xl border p-5 ${p.id === ent?.plan_id ? 'border-forest bg-sage/40' : 'border-line'}`}>
            <h3 className="font-display text-2xl font-semibold text-forest">{p.name}</h3>
            <p className="text-forest">{amt == null ? '—' : peso(amt)}<span className="text-sm text-forest/60">/{billing === 'annual' ? 'year' : 'month'}</span>{promo.pct > 0 && amt != null && <span className="ml-2 text-xs text-clay line-through">{peso(billing === 'annual' ? p.annual_price : p.monthly_price)}</span>}</p>
            <p className="mt-1 text-xs text-forest/65">{p.tagline}</p>
            {p.id === ent?.plan_id && ent?.status === 'active' && ent?.billing_period === billing ? <p className="mt-4 text-sm font-semibold text-forest">Your current plan</p>
              : isOwner && (PAYMENT_PROVIDERS.length > 0 && amt != null
                ? <Btn className="mt-4 !py-1.5 text-xs" disabled={!!busy} onClick={() => checkout(p)}>{busy === p.id ? 'Redirecting…' : ent?.status === 'active' ? `Switch to ${p.name}` : `Choose ${p.name}`}</Btn>
                : <Btn variant="ghost" className="mt-4 !py-1.5 text-xs" onClick={() => request(p)}>Request this plan</Btn>)}</div>) })}</div>
        <p className="mt-4 text-xs text-forest/60">{PAYMENT_PROVIDERS.length ? 'You’ll be taken to our payment partner’s secure page. Prices come from our plan list and are confirmed server-side. Card details never touch EverAfter.' : 'Online checkout isn’t enabled yet. Plan changes are handled by our team within one business day.'}</p>
      </Card>
      {isOwner && ent?.status !== 'cancelled' && <Card title="Cancel subscription"><p className="text-sm text-forest/75">Cancelling stops renewals. <b>Your wedding data is never deleted</b> — you can still view and export it.</p><Btn variant="danger" className="mt-3" onClick={() => setCancel(true)}>Cancel subscription</Btn></Card>}
      <Card title="Billing history">{data?.payments?.length ? <DataTable data={data.payments} pageSize={5} searchPlaceholder="Search…" columns={[
        { header: 'Invoice', accessorKey: 'invoice_number', cell: ({ getValue }) => getValue() ?? '—' }, { header: 'Plan', accessorKey: 'plan_id', cell: ({ getValue }) => planName(getValue()) ?? '—' },
        { header: 'Amount', accessorKey: 'amount', cell: ({ getValue }) => peso(getValue()) }, { header: 'Status', accessorKey: 'status', cell: ({ getValue }) => <Badge>{getValue()}</Badge> },
        { header: 'Date', accessorKey: 'created_at', cell: ({ row }) => dateFmt(row.original.paid_at || row.original.created_at) },
        { id: 'inv', header: '', enableSorting: false, cell: ({ row }) => row.original.status === 'paid' && row.original.invoice_number && <button type="button" className="text-xs underline" onClick={() => openInvoice(row.original, user, w, planName(row.original.plan_id))}>Invoice</button> }]} /> : <Empty>No payments yet.</Empty>}</Card>
      {cancel && <Confirm danger title="Cancel your subscription?" message="Your workspace becomes read-only. All wedding data is kept, and you can subscribe again any time." confirmLabel="Cancel subscription" onClose={() => setCancel(false)} onConfirm={doCancel} />}
    </div>
  )
}
