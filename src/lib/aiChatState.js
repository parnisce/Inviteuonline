// Remembers which AI conversation a couple had open, so a refresh brings it back.
// Stored in this browser only (localStorage), per wedding. The conversation itself lives in the database.
// "c" is the open conversation id, or '' when the couple deliberately started a new chat or cleared it; "a" is the assistant they had picked.

export const chatKey = (weddingId) => `nuptera.ai.chat.${weddingId}`

export function loadSavedChat(storage, weddingId) {
  try {
    const j = JSON.parse(storage?.getItem(chatKey(weddingId)) ?? 'null')
    if (!j || typeof j !== 'object') return null
    return { c: typeof j.c === 'string' ? j.c : null, a: typeof j.a === 'string' ? j.a : null }
  } catch { return null }   // corrupt value, or storage blocked (private mode)
}

export function saveChat(storage, weddingId, conversationId, agentId) {
  try { storage?.setItem(chatKey(weddingId), JSON.stringify({ c: conversationId ?? '', a: agentId ?? null })) } catch { /* storage full or blocked: the chat just will not be remembered */ }
}

/**
 * Decide what to show when the page opens.
 *  - They started a new chat or cleared it last time (c === ''): show an empty chat with the assistant they had picked.
 *  - They had a conversation open that still exists: reopen it.
 *  - Nothing saved here (first visit, another browser, or that conversation is gone): reopen the most recent one.
 * `convs` must be newest first. Returns { conv, agent }: conv is a conversation row or null; agent is an enabled assistant id or null.
 */
export function pickRestore(saved, convs, agents) {
  const usable = (id) => (agents ?? []).some((a) => a.id === id && a.enabled) ? id : null
  if (saved && saved.c === '') return { conv: null, agent: usable(saved.a) }
  const list = convs ?? []
  const conv = list.find((c) => c.id === saved?.c) ?? list[0] ?? null
  return { conv, agent: conv ? conv.agent_id : usable(saved?.a) }
}
