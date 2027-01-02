import { useState } from 'react'
import useSession from '@/lib/useSession'
import { supabase } from '@/lib/supabase'
import { Btn, Card, Confirm, FormField, PageHeader, useToast } from '@/admin/ui'
import { DATA_REQUESTS } from '@/lib/dataRequests'

export default function AccountSettings() {
  const { user } = useSession()
  const toast = useToast()
  const meta = user?.user_metadata ?? {}
  const [name, setName] = useState({ first: meta.first_name ?? '', last: meta.last_name ?? '' })
  const [pw, setPw] = useState({ a: '', b: '' })
  const [ticket, setTicket] = useState({ subject: '', body: '' })
  const [ask, setAsk] = useState(null)
  const saveName = async () => {
    const full = `${name.first.trim()} ${name.last.trim()}`.trim(); if (!full) return toast('Enter your name.', 'error')
    const [a, b] = await Promise.all([supabase.auth.updateUser({ data: { first_name: name.first.trim(), last_name: name.last.trim(), full_name: full } }), supabase.from('profiles').update({ first_name: name.first.trim(), last_name: name.last.trim(), full_name: full }).eq('id', user.id)])
    toast(a.error || b.error ? (a.error || b.error).message : 'Profile saved.', a.error || b.error ? 'error' : 'ok')
  }
  const savePw = async () => {
    if (pw.a.length < 8) return toast('Use at least 8 characters.', 'error'); if (pw.a !== pw.b) return toast('Passwords do not match.', 'error')
    const { error } = await supabase.auth.updateUser({ password: pw.a }); if (error) toast(error.message, 'error'); else { toast('Password changed.'); setPw({ a: '', b: '' }) }
  }
  const send = async () => {
    if (!ticket.subject.trim() || !ticket.body.trim()) return toast('Add a subject and message.', 'error')
    const { error } = await supabase.from('support_tickets').insert({ user_id: user.id, subject: ticket.subject.trim(), body: ticket.body.trim() })
    if (error) toast(error.message, 'error'); else { toast('Message sent to support.'); setTicket({ subject: '', body: '' }) }
  }
  const sendRequest = async (kind) => {
    const r = DATA_REQUESTS[kind]
    const { error } = await supabase.from('support_tickets').insert({ user_id: user.id, subject: r.subject, body: r.body(user.email) })
    if (error) toast(error.message, 'error'); else toast(r.done)
    setAsk(null)
  }
  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title="Account Settings" subtitle={user?.email} />
      <Card title="Profile"><div className="grid gap-3 sm:grid-cols-2"><FormField f={{ name: 'fn', label: 'First name' }} value={name.first} onChange={(v) => setName({ ...name, first: v })} /><FormField f={{ name: 'ln', label: 'Last name' }} value={name.last} onChange={(v) => setName({ ...name, last: v })} /></div><Btn className="mt-3" onClick={saveName}>Save profile</Btn></Card>
      <Card title="Change password"><div className="grid gap-3 sm:grid-cols-2"><FormField f={{ name: 'pa', label: 'New password', type: 'password' }} value={pw.a} onChange={(v) => setPw({ ...pw, a: v })} /><FormField f={{ name: 'pb', label: 'Confirm', type: 'password' }} value={pw.b} onChange={(v) => setPw({ ...pw, b: v })} /></div><Btn className="mt-3" onClick={savePw}>Update password</Btn></Card>
      <Card title="Contact support"><div className="space-y-3"><FormField f={{ name: 'ts', label: 'Subject' }} value={ticket.subject} onChange={(v) => setTicket({ ...ticket, subject: v })} /><FormField f={{ name: 'tb', label: 'How can we help?', type: 'textarea', rows: 4 }} value={ticket.body} onChange={(v) => setTicket({ ...ticket, body: v })} /><Btn onClick={send}>Send to support</Btn></div></Card>
      <Card title="Your data">
        <p className="text-sm text-forest/75">You can ask for a copy of the personal information we hold about you, or ask us to delete your account. Both go to our team, who check it is you and reply by email. Nothing is deleted without your confirmation.</p>
        <div className="mt-3 flex flex-wrap gap-2"><Btn variant="ghost" onClick={() => setAsk('export')}>Request a copy of my data</Btn><Btn variant="danger" onClick={() => setAsk('delete')}>Request account deletion</Btn></div>
      </Card>
      {ask === 'export' && <Confirm title="Request a copy of your data" message="We will email you a copy of the personal information connected to your account. Send this request?" confirmLabel="Send request" onConfirm={() => sendRequest('export')} onClose={() => setAsk(null)} />}
      {ask === 'delete' && <Confirm danger title="Request account deletion" message="This asks us to delete your account, your wedding workspace and the guest details in it. We will email you to confirm before anything is removed. Send this request?" confirmLabel="Send deletion request" onConfirm={() => sendRequest('delete')} onClose={() => setAsk(null)} />}
    </div>
  )
}
