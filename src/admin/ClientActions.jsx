import { useState } from 'react'
import { Btn, Confirm, FormField, Modal, useToast } from './ui'
import useAsync, { unwrap } from './useAsync'
import { supabase } from '@/lib/supabase'
import { cancelSubscription, changePlan, extendTrial, renameUser, setSuspended } from './clientOps'

/** Dialogs for the admin actions on one client. Render <ClientActions client={…} onDone={reload}/>. */
export default function ClientActions({ client, onDone, compact }) {
  const [dlg, setDlg] = useState(null)
  const toast = useToast()
  const { data: plans } = useAsync(async () => unwrap(await supabase.from('plans').select('id,name').order('sort_order')), [])
  const [form, setForm] = useState({})
  const open = (name, init = {}) => { setForm(init); setDlg(name) }
  const run = async (fn, ok) => {
    try { await fn(); toast(ok); setDlg(null); onDone?.() } catch (e) { toast(e.message, 'error') }
  }
  const suspended = client.status === 'suspended'
  const sz = compact ? '!px-2.5 !py-1 text-xs' : ''
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        <Btn variant="ghost" className={sz} onClick={() => open('edit', { full_name: client.full_name ?? '' })}>Edit</Btn>
        <Btn variant="ghost" className={sz} onClick={() => open('plan', { plan_id: client.plan_id ?? plans?.[0]?.id ?? 'basic', billing_period: 'monthly', discount_percent: 0 })}>Change plan</Btn>
        <Btn variant="ghost" className={sz} onClick={() => open('trial', { days: 7 })}>Extend trial</Btn>
        {suspended ? <Btn variant="ghost" className={sz} onClick={() => open('reactivate')}>Reactivate</Btn> : <Btn variant="ghost" className={`${sz} !text-clay`} onClick={() => open('suspend')}>Suspend</Btn>}
        <Btn variant="ghost" className={`${sz} !text-clay`} onClick={() => open('cancel')}>Cancel subscription</Btn>
      </div>

      {dlg === 'edit' && <Modal title="Edit account" onClose={() => setDlg(null)}><div className="space-y-4">
        <FormField f={{ name: 'full_name', label: 'Full name' }} value={form.full_name} onChange={(v) => setForm({ full_name: v })} />
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setDlg(null)}>Cancel</Btn><Btn onClick={() => run(() => renameUser(client.user_id, form.full_name.trim()), 'Account updated.')}>Save</Btn></div></div></Modal>}

      {dlg === 'plan' && <Modal title="Change plan" onClose={() => setDlg(null)}><div className="space-y-4">
        <FormField f={{ name: 'plan_id', label: 'Plan', type: 'select', options: (plans ?? []).map((p) => ({ value: p.id, label: p.name })) }} value={form.plan_id} onChange={(v) => setForm((f) => ({ ...f, plan_id: v }))} />
        <FormField f={{ name: 'billing_period', label: 'Billing', type: 'select', options: ['monthly', 'annual'] }} value={form.billing_period} onChange={(v) => setForm((f) => ({ ...f, billing_period: v }))} />
        <FormField f={{ name: 'discount_percent', label: 'Discount %', type: 'number', help: '0–100. Applied to recurring revenue.' }} value={form.discount_percent} onChange={(v) => setForm((f) => ({ ...f, discount_percent: v }))} />
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setDlg(null)}>Cancel</Btn><Btn onClick={() => run(() => changePlan(client.user_id, form), 'Plan updated.')}>Apply</Btn></div></div></Modal>}

      {dlg === 'trial' && <Modal title="Extend trial" onClose={() => setDlg(null)}><div className="space-y-4">
        <FormField f={{ name: 'days', label: 'Days to add', type: 'number' }} value={form.days} onChange={(v) => setForm({ days: v })} />
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setDlg(null)}>Cancel</Btn><Btn onClick={() => run(() => { const d = Number(form.days); if (!(d > 0 && d <= 365)) throw new Error('Enter 1–365 days.'); return extendTrial(client.user_id, d) }, 'Trial extended.')}>Extend</Btn></div></div></Modal>}

      {dlg === 'suspend' && <Confirm danger title="Suspend account?" message={`${client.full_name || client.email} will be marked suspended. Their wedding data is kept.`} confirmLabel="Suspend" onClose={() => setDlg(null)} onConfirm={() => run(() => setSuspended(client.user_id, true), 'Account suspended.')} />}
      {dlg === 'reactivate' && <Confirm title="Reactivate account?" message={`${client.full_name || client.email} will be marked active again.`} confirmLabel="Reactivate" onClose={() => setDlg(null)} onConfirm={() => run(() => setSuspended(client.user_id, false), 'Account reactivated.')} />}
      {dlg === 'cancel' && <Confirm danger title="Cancel subscription?" message="The subscription will be marked cancelled. Wedding data is never deleted, and history is kept." confirmLabel="Cancel subscription" onClose={() => setDlg(null)} onConfirm={() => run(() => cancelSubscription(client.user_id), 'Subscription cancelled.')} />}
    </>
  )
}
