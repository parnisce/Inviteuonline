import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { callFunction } from '@/lib/fn'
import useAsync, { unwrap } from '@/admin/useAsync'
import { Badge, Btn, Card, Empty, ErrorBox, PageHeader, useToast } from '@/admin/ui'
import { ago, dateFmt } from '@/admin/fmt'
import { useWedding } from '../WeddingContext'
import Markdown from '@/components/Markdown'
import { loadSavedChat, pickRestore, saveChat } from '@/lib/aiChatState'
import { SUGGEST_PROMPT, profileSuggestions } from '@/lib/aiSuggest'
import { KIND_LABEL, buildActivity } from '@/lib/aiActivity'

const PROMPTS = {
  nia: ['What should we focus on this week?', 'Review our overall wedding progress.', 'What is overdue or coming up soon?'],
  budget: ['How is our budget looking?', 'Which categories are over their estimate?', 'What payments are due in the next 30 days?'],
  vera: ['Which vendors are still missing a quotation or contract?', 'Compare the quotations we have by category.', 'Draft an inquiry message for our florist.'],
  gia: ['Who has not replied to our invitation yet?', 'Draft a friendly RSVP reminder I can copy.', 'How many guests are confirmed so far?'],
  lumi: ['Suggest three colour palettes for our style.', 'Write a short welcome message for our wedding website.', 'Give me decoration ideas that fit our theme.'],
  eli: ['Check our wedding-day timeline for problems.', 'What is missing from our schedule?', 'Suggest a preparation checklist for the morning of the wedding.'],
}
const ERR = {
  ai_disabled: 'The AI Copilot is not switched on for this site yet.',
  plan_required: 'The AI Copilot is included in the Pro and Premium plans.',
  quota_exceeded: 'You have used all of this month’s AI messages.',
  agent_quota_exceeded: 'This assistant’s monthly limit for your wedding has been reached. Try another assistant, or wait until next month.',
  rate_limited: 'You are sending messages too quickly. Please wait a minute.',
  ai_not_configured: 'The AI Copilot is switched on but not connected to an AI provider yet.',
  ai_unavailable: 'The AI service did not respond. Please try again in a moment.',
  ai_timeout: 'That took too long to answer. Try a shorter question, or try again in a moment.',
  ai_busy: 'The AI service is busy right now. Please try again in a minute.',
  agent_disabled: 'That assistant is turned off right now.',
  forbidden: 'Only the couple can use the AI Copilot.',
  account_inactive: 'This account is not active.',
}
const SEVERITY_TONE = { urgent: 'red', attention: 'gold', info: 'green' }

export default function AiCenter() {
  const { wedding, writable } = useWedding()
  const toast = useToast()
  const [tick, setTick] = useState(0)
  const refresh = () => setTick((t) => t + 1)
  const [agentId, setAgentId] = useState('nia')
  const [convId, setConvId] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [chatError, setChatError] = useState(null)
  const [memText, setMemText] = useState('')
  const [editId, setEditId] = useState(null)
  const [editText, setEditText] = useState('')
  const endRef = useRef(null)
  const restored = useRef(false)
  const [restoring, setRestoring] = useState(true)   // true until we know whether to reopen a saved conversation

  const { data, error, loading } = useAsync(async () => {
    const [st, ag, cv, ac, me, rc] = await Promise.all([
      supabase.rpc('ai_status', { p_wedding: wedding.id }),
      supabase.from('ai_agents').select('id,name,title,description,enabled,sort').order('sort'),
      supabase.from('ai_conversations').select('id,agent_id,title,updated_at').eq('wedding_id', wedding.id).order('updated_at', { ascending: false }).limit(15),
      supabase.from('ai_action_requests').select('id,agent_id,action_type,title,description,status,expires_at,created_at,error').eq('wedding_id', wedding.id).order('created_at', { ascending: false }).limit(40),
      supabase.from('ai_memory').select('id,kind,content,source,created_at').eq('wedding_id', wedding.id).order('created_at', { ascending: false }),
      supabase.from('ai_recommendations').select('id,kind,severity,title,body,draft,created_at').eq('wedding_id', wedding.id).eq('status', 'open').order('created_at', { ascending: false }).limit(20),
    ])
    return { status: unwrap(st), agents: unwrap(ag), convs: unwrap(cv), actions: unwrap(ac), memory: unwrap(me), recs: unwrap(rc) }
  }, [wedding.id, tick])

  const agents = data?.agents ?? []
  const agent = agents.find((a) => a.id === agentId)
  const pending = (data?.actions ?? []).filter((a) => a.status === 'pending' && new Date(a.expires_at) > new Date())
  const st = data?.status
  const suggestions = useMemo(() => profileSuggestions(wedding, data?.memory), [wedding, data?.memory])
  const activity = useMemo(() => buildActivity({ convs: data?.convs, actions: data?.actions, memory: data?.memory, recs: data?.recs, agents: data?.agents }), [data])
  const usable = st?.enabled && st?.allowed && (st?.limit ?? 0) > (st?.used ?? 0)

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, busy])

  const openConv = useCallback(async (c) => {
    setConvId(c.id); setAgentId(c.agent_id); setChatError(null)
    saveChat(localStorage, wedding.id, c.id, c.agent_id)
    const { data: ms, error: e } = await supabase.from('ai_messages').select('id,role,content,created_at').eq('conversation_id', c.id).order('created_at')
    if (e) return toast('Could not load that conversation.', 'error')
    setMessages(ms)
  }, [toast, wedding.id])
  const newChat = (nextAgent = agentId) => { setConvId(null); setMessages([]); setChatError(null); saveChat(localStorage, wedding.id, null, nextAgent) }

  // On the first load, bring back the conversation the couple had open (or the latest one) instead of an empty chat.
  useEffect(() => {
    if (restored.current || !data) return
    restored.current = true
    const { conv, agent: ag } = pickRestore(loadSavedChat(localStorage, wedding.id), data.convs, data.agents)
    const finish = async () => { if (conv) await openConv(conv); else if (ag) setAgentId(ag); setRestoring(false) }
    finish()
  }, [data, wedding.id, openConv])

  const send = async (text) => {
    const message = (text ?? draft).trim()
    if (!message || busy) return
    setBusy(true); setChatError(null); setDraft('')
    setMessages((m) => [...m, { id: `u${Date.now()}`, role: 'user', content: message }])
    const { data: r, error: e } = await callFunction('ai-chat', { wedding_id: wedding.id, agent_id: agentId, message, conversation_id: convId })
    setBusy(false)
    if (e) { setChatError(ERR[e] ?? 'Something went wrong. Please try again.'); refresh(); return }
    setConvId(r.conversation_id); saveChat(localStorage, wedding.id, r.conversation_id, agentId)
    setMessages((m) => [...m, { id: `a${Date.now()}`, role: 'assistant', content: r.reply }])
    refresh()
  }

  const decide = async (a, decision) => {
    const { data: r, error: e } = await callFunction('ai-approve', { action_id: a.id, decision })
    if (e) toast(e === 'expired' ? 'That request has expired.' : e === 'subscription_inactive' ? 'Your subscription is not active, so changes are paused.' : 'Could not complete that. Please try again.', 'error')
    else toast(decision === 'approve' ? (r.status === 'executed' ? 'Approved and done.' : 'Approved.') : 'Request rejected.')
    refresh()
  }

  const addMemory = async () => {
    const content = memText.trim(); if (!content) return
    const { error: e } = await supabase.from('ai_memory').insert({ wedding_id: wedding.id, content, kind: 'fact', source: 'user', created_by: (await supabase.auth.getUser()).data.user?.id })
    if (e) return toast('Could not save that note.', 'error')
    setMemText(''); refresh()
  }
  const saveSuggestion = async (s) => {
    const { error: e } = await supabase.from('ai_memory').insert({ wedding_id: wedding.id, content: s.content, kind: 'fact', source: 'user', created_by: (await supabase.auth.getUser()).data.user?.id })
    if (e) return toast('Could not save that note.', 'error')
    toast('Saved to memory.'); refresh()
  }
  const saveAllSuggestions = async () => {
    const uid = (await supabase.auth.getUser()).data.user?.id
    const { error: e } = await supabase.from('ai_memory').insert(suggestions.map((s) => ({ wedding_id: wedding.id, content: s.content, kind: 'fact', source: 'user', created_by: uid })))
    if (e) return toast('Could not save those notes.', 'error')
    toast('Saved to memory.'); refresh()
  }
  const askForSuggestions = () => { toast('Asking your assistant. Its suggestions appear under "Waiting for your approval".'); send(SUGGEST_PROMPT) }
  const setRec = async (id, status) => {
    const { error: e } = await supabase.rpc('ai_set_recommendation_status', { p_id: id, p_status: status })
    if (e) return toast('Could not update that suggestion.', 'error')
    refresh()
  }
  const copyDraft = async (text) => {
    try { await navigator.clipboard.writeText(text); toast('Message copied. Paste it wherever you like.') } catch { toast('Could not copy. Select the text and copy it instead.', 'error') }
  }
  const saveMemory = async () => {
    const content = editText.trim(); if (!content) return
    const { error: e } = await supabase.from('ai_memory').update({ content }).eq('id', editId)
    if (e) return toast('Could not save that note.', 'error')
    setEditId(null); refresh()
  }
  const delMemory = async (id) => { const { error: e } = await supabase.from('ai_memory').delete().eq('id', id); if (e) toast('Could not delete that note.', 'error'); else refresh() }
  const delConv = async (id) => {
    const { error: e } = await supabase.from('ai_conversations').delete().eq('id', id)
    if (e) { toast('Could not delete that conversation.', 'error'); return false }
    if (id === convId) newChat()
    refresh(); return true
  }
  const clearChat = async () => {
    if (!convId) return newChat()
    if (!window.confirm('Clear this chat? The conversation is deleted for good. Your saved wedding memory notes stay.')) return
    if (await delConv(convId)) toast('Chat cleared.')
  }

  const banner = useMemo(() => {
    if (!st) return null
    if (!st.enabled) return { tone: 'gold', text: 'The AI Copilot is not switched on for this site yet. You can read about the assistants below; chat opens once it is enabled.' }
    if (!st.allowed) return { tone: 'gold', text: 'The AI Copilot is included in the Pro and Premium plans.', link: true }
    if (st.used >= st.limit) return { tone: 'gold', text: `You have used all ${st.limit} AI messages for this month. The count resets on the 1st.` }
    return null
  }, [st])

  if (error) return <ErrorBox error={error} onRetry={refresh} />
  return (
    <div>
      <PageHeader title="AI Copilot" subtitle="Ask Nuptera’s assistants about your wedding. They read your real checklist, budget, guests and vendors, and anything they want to change waits for your approval."
        actions={st && <span className="rounded-full bg-sage px-3 py-1 text-xs font-semibold text-forest">{st.limit ? `${Math.max(0, st.limit - st.used)} of ${st.limit} messages left this month` : 'No messages on this plan'}</span>} />
      {banner && <div className="mb-5 rounded-lg border border-gold/50 bg-gold/10 px-4 py-3 text-sm text-forest">{banner.text} {banner.link && <Link to="/app/subscription" className="font-semibold underline">See plans</Link>}</div>}

      <Card title="From your assistants" className="mb-5">
        {!data?.recs?.length ? <p className="text-sm text-forest/60">Your daily briefing and any reminders appear here each morning once the AI Copilot is switched on. Nuptera prepares them from your own records and never sends anything for you.</p> : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.recs.map((r) => (
              <li key={r.id} className="min-w-0 rounded-lg border border-line bg-ivory p-4">
                <div className="flex flex-wrap items-center gap-2"><Badge tone={SEVERITY_TONE[r.severity]}>{r.severity}</Badge><span className="text-[0.7rem] uppercase tracking-wider text-gold">{KIND_LABEL[r.kind] ?? r.kind}</span><span className="text-xs text-forest/50">{ago(r.created_at)}</span></div>
                <p className="mt-1.5 text-sm font-semibold text-forest">{r.title}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-forest/80">{r.body}</p>
                {r.draft && <div className="mt-2.5 rounded-md border border-dashed border-line bg-warm p-3"><p className="whitespace-pre-wrap text-xs leading-relaxed text-forest/80">{r.draft}</p><Btn variant="ghost" className="mt-2 !px-2.5 !py-1 text-xs" onClick={() => copyDraft(r.draft)}>Copy message</Btn></div>}
                <div className="mt-3 flex gap-2"><Btn variant="ghost" className="!px-2.5 !py-1 text-xs" disabled={!writable} onClick={() => setRec(r.id, 'done')}>Mark done</Btn><Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => setRec(r.id, 'dismissed')}>Dismiss</Btn></div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[17rem_minmax(0,1fr)_21rem]">
        {/* Assistants and conversations */}
        <div className="order-2 space-y-5 xl:order-1">
          <Card title="Assistants">
            <ul className="space-y-2">
              {agents.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => { setAgentId(a.id); newChat(a.id) }} disabled={!a.enabled} aria-pressed={agentId === a.id}
                    className={`w-full rounded-lg border px-3 py-2.5 text-left transition disabled:opacity-50 ${agentId === a.id ? 'border-forest bg-sage/50' : 'border-line bg-warm hover:border-forest'}`}>
                    <span className="flex items-baseline justify-between gap-2"><b className="text-sm text-forest">{a.name}</b><span className="text-[0.7rem] uppercase tracking-wider text-gold">{a.title}</span></span>
                    <span className="mt-1 block text-xs leading-snug text-forest/70">{a.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Conversations" action={<Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => newChat()}>New</Btn>}>
            {!data?.convs?.length ? <p className="text-sm text-forest/60">No conversations yet.</p> : (
              <ul className="space-y-1">
                {data.convs.map((c) => (
                  <li key={c.id} className={`flex items-center gap-1 rounded-md ${c.id === convId ? 'bg-sage/50' : ''}`}>
                    <button type="button" onClick={() => openConv(c)} className="min-w-0 flex-1 px-2 py-1.5 text-left text-sm text-forest"><span className="block truncate">{c.title}</span><span className="text-xs text-forest/55">{ago(c.updated_at)}</span></button>
                    <button type="button" aria-label={`Delete conversation ${c.title}`} onClick={() => delConv(c.id)} className="px-2 text-forest/40 hover:text-clay">×</button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* Chat */}
        <Card className="order-1 flex min-h-[32rem] min-w-0 flex-col !p-0 xl:order-2">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <div className="min-w-0"><b className="font-display text-lg text-forest">{agent?.name ?? 'Nora'}</b> <span className="text-sm text-forest/60">· {agent?.title ?? 'Wedding Planner'}</span></div>
            <div className="flex shrink-0 items-center gap-2">
              <label className="xl:hidden"><span className="sr-only">Choose an assistant</span>
                <select value={agentId} onChange={(e) => { setAgentId(e.target.value); newChat(e.target.value) }} className="rounded-md border border-line bg-warm px-2 py-1 text-sm text-forest">{agents.filter((a) => a.enabled).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
              {(convId || messages.length > 0) && (
                <>
                  <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" disabled={busy} onClick={() => newChat()}>New chat</Btn>
                  <Btn variant="ghost" className="!px-2.5 !py-1 text-xs !text-clay" disabled={busy} onClick={clearChat}>Clear chat</Btn>
                </>
              )}
            </div>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4" aria-live="polite">
            {!messages.length && !loading && !restoring && (
              <div className="py-6 text-center">
                <p className="text-sm text-forest/70">{agent?.description}</p>
                {usable && <div className="mt-4 flex flex-wrap justify-center gap-2">{(PROMPTS[agentId] ?? []).map((p) => <button key={p} type="button" onClick={() => send(p)} className="rounded-full border border-line bg-warm px-3 py-1.5 text-xs text-forest hover:border-forest">{p}</button>)}</div>}
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${m.role === 'user' ? 'whitespace-pre-wrap bg-forest text-warm' : 'border border-line bg-ivory text-forest'}`}>{m.role === 'user' ? m.content : <Markdown text={m.content} />}</div>
              </div>
            ))}
            {busy && <div className="flex justify-start" role="status"><div className="rounded-2xl border border-line bg-ivory px-4 py-2.5 text-sm text-forest/60">{agent?.name ?? 'Nora'} is looking at your wedding…</div></div>}
            {chatError && <p role="alert" className="rounded-lg border border-clay/40 bg-clay/10 px-3 py-2 text-sm text-clay">{chatError}</p>}
            <div ref={endRef} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send() }} className="flex items-end gap-2 border-t border-line p-3">
            <label htmlFor="ai-msg" className="sr-only">Message</label>
            <textarea id="ai-msg" rows={2} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} disabled={!usable || busy}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
              placeholder={usable ? `Ask ${agent?.name ?? 'Nora'} anything about your wedding…` : 'Chat is not available right now.'}
              className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-line bg-warm px-3 py-2 text-sm text-forest outline-none focus:border-forest disabled:bg-sage/30" />
            <Btn type="submit" disabled={!usable || busy || !draft.trim()}>{busy ? 'Sending…' : 'Send'}</Btn>
          </form>
          <p className="px-5 pb-3 text-[0.7rem] text-forest/50">AI can make mistakes. Check important details. Budget and RSVP numbers come from your records.</p>
        </Card>

        {/* Approvals, memory, activity */}
        <div className="order-3 space-y-5">
          <Card title="Waiting for your approval">
            {!pending.length ? <p className="text-sm text-forest/60">Nothing is waiting. When an assistant suggests adding a task or remembering a preference, it appears here first.</p> : (
              <ul className="space-y-3">
                {pending.map((a) => (
                  <li key={a.id} className="rounded-lg border border-line bg-ivory p-3">
                    <p className="text-sm font-semibold text-forest">{a.title}</p>
                    <p className="mt-0.5 text-xs text-forest/65">{a.description}</p>
                    <p className="mt-1 text-[0.7rem] text-forest/50">Suggested by {agents.find((x) => x.id === a.agent_id)?.name ?? 'an assistant'} · expires {dateFmt(a.expires_at)}</p>
                    <div className="mt-2.5 flex gap-2"><Btn className="!py-1.5 text-xs" disabled={!writable} onClick={() => decide(a, 'approve')}>Approve</Btn><Btn variant="ghost" className="!py-1.5 text-xs" onClick={() => decide(a, 'reject')}>Reject</Btn></div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Wedding memory">
            <p className="mb-3 text-xs text-forest/60">Preferences and decisions the assistants can remember, such as your theme or colours. You control this list: edit or delete any note. The assistants look up the notes that match each question.</p>
            {!data?.memory?.length ? <Empty>Nothing saved yet.</Empty> : (
              <ul className="mb-3 space-y-2">{data.memory.map((m) => (
                <li key={m.id} className="flex items-start gap-2 rounded-md bg-ivory px-3 py-2 text-sm text-forest">
                  {editId === m.id ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-2"><label htmlFor={`mem-${m.id}`} className="sr-only">Edit note</label>
                      <textarea id={`mem-${m.id}`} rows={2} maxLength={1000} value={editText} onChange={(e) => setEditText(e.target.value)} className="w-full rounded-md border border-line bg-warm px-2 py-1.5 text-sm text-forest outline-none focus:border-forest" />
                      <span className="flex gap-2"><Btn variant="ghost" disabled={!editText.trim()} onClick={saveMemory}>Save</Btn><Btn variant="ghost" onClick={() => setEditId(null)}>Cancel</Btn></span></div>
                  ) : (<>
                    <span className="flex-1">{m.content}<span className="ml-1.5 text-[0.65rem] uppercase tracking-wide text-gold">{m.source === 'ai' ? 'approved suggestion' : 'you'}</span></span>
                    {writable && <button type="button" aria-label="Edit this note" onClick={() => { setEditId(m.id); setEditText(m.content) }} className="text-xs text-forest/50 hover:text-forest">Edit</button>}
                    <button type="button" aria-label="Delete this note" onClick={() => delMemory(m.id)} className="text-forest/40 hover:text-clay">×</button></>)}</li>))}</ul>
            )}
            {writable && suggestions.length > 0 && (
              <div className="mb-3 rounded-lg border border-gold/40 bg-gold/5 p-3">
                <div className="mb-2 flex items-center justify-between gap-2"><p className="text-xs font-semibold text-forest">Suggested from your wedding profile</p>
                  {suggestions.length > 1 && <button type="button" onClick={saveAllSuggestions} className="text-xs font-semibold text-forest underline-offset-2 hover:underline">Save all</button>}</div>
                <ul className="space-y-1.5">{suggestions.map((s) => (
                  <li key={s.key} className="flex items-center justify-between gap-2 text-sm text-forest"><span className="min-w-0">{s.content}</span><Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => saveSuggestion(s)}>Save</Btn></li>))}</ul>
              </div>
            )}
            <Btn variant="ghost" className="mb-3 w-full" disabled={!usable || busy || !writable} onClick={askForSuggestions}>Ask {agent?.name ?? 'an assistant'} to suggest notes</Btn>
            <div className="flex gap-2"><label htmlFor="mem" className="sr-only">New note</label><input id="mem" value={memText} onChange={(e) => setMemText(e.target.value)} maxLength={1000} placeholder="e.g. We want sage green and gold" disabled={!writable}
              className="min-w-0 flex-1 rounded-md border border-line bg-warm px-3 py-2 text-sm text-forest outline-none focus:border-forest" /><Btn variant="ghost" disabled={!memText.trim() || !writable} onClick={addMemory}>Add</Btn></div>
          </Card>
          <Card title="Recent activity">
            {!activity.length ? <p className="text-sm text-forest/60">Your chats, the assistants’ suggestions and the notes you save will be listed here.</p> : (
              <ul className="space-y-2.5">{activity.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-2 text-sm"><span className="min-w-0 text-forest"><span className="block break-words">{i.text}</span><span className="text-xs text-forest/50">{ago(i.at)}</span></span>
                  <Badge tone={i.tone}>{i.tag}</Badge></li>))}</ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
