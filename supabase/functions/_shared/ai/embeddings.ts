// Semantic memory helpers. Notes live in ai_memory (the source of truth); an embedding is only a search index over them.
// The default embedder is Supabase's built-in gte-small model (384 numbers per text), which runs inside the Edge Function
// runtime, so no note text is sent to another company and there is no extra bill. Everything degrades gracefully: if the
// model is unavailable, recall falls back to the newest notes and chat keeps working.
import { safeText } from './logic.ts'

// deno-lint-ignore no-explicit-any
type Db = any
// deno-lint-ignore no-explicit-any
declare const Supabase: any

export const EMBED_MODEL = 'gte-small'
export const EMBED_DIM = 384
export type Embedder = (texts: string[]) => Promise<number[][]>
export class EmbeddingError extends Error { constructor(m: string) { super(m); this.name = 'EmbeddingError' } }

/** The built-in Supabase embedder. The model session is created on first use only. */
export function supabaseEmbedder(): Embedder {
  let session: { run: (t: string, o: Record<string, unknown>) => Promise<ArrayLike<number>> } | null = null
  return async (texts) => {
    if (typeof Supabase === 'undefined' || !Supabase?.ai?.Session) throw new EmbeddingError('embeddings_unavailable')
    session ??= new Supabase.ai.Session(EMBED_MODEL)
    const out: number[][] = []
    for (const t of texts) out.push(Array.from(await session!.run(t, { mean_pool: true, normalize: true })))
    return out
  }
}

/** Validates an embedding and formats it as a pgvector literal such as [0.1,0.2,...]. */
export function toVectorLiteral(v: unknown): string {
  if (!Array.isArray(v) || v.length !== EMBED_DIM || v.some((n) => typeof n !== 'number' || !Number.isFinite(n))) throw new EmbeddingError('bad_vector')
  return `[${v.join(',')}]`
}

type Pending = { id: string; content: string; content_hash: string }

/** Embeds notes that are new or were edited. The wedding is never passed to the store function: it comes from the note row. */
export async function embedPending(db: Db, embedder: Embedder, opts: { weddingId?: string | null; limit?: number } = {}) {
  const { data, error } = await db.rpc('ai_memories_to_embed', { p_wedding: opts.weddingId ?? null, p_limit: opts.limit ?? 50 })
  if (error) throw new EmbeddingError('pending_failed')
  const pending = (data ?? []) as Pending[]
  let embedded = 0, skipped = 0
  for (let i = 0; i < pending.length; i += 16) {
    const batch = pending.slice(i, i + 16)
    const vectors = await embedder(batch.map((r) => safeText(r.content, 1000)))
    if (vectors.length !== batch.length) throw new EmbeddingError('embedder_mismatch')
    for (let j = 0; j < batch.length; j++) {
      const r = await db.rpc('ai_store_embedding', { p_memory: batch[j].id, p_embedding: toVectorLiteral(vectors[j]), p_model: EMBED_MODEL, p_hash: batch[j].content_hash })
      if (r.error) throw new EmbeddingError('store_failed')
      if (r.data === true) embedded++; else skipped++      // false = the note was edited or deleted while we worked; the next pass handles it
    }
  }
  return { embedded, skipped, pending: pending.length }
}

export type RecalledMemory = { id?: string; kind: string; content: string; similarity?: number }
export type Recall = { mode: 'semantic' | 'recent'; rows: RecalledMemory[] }

/**
 * The notes to show the assistant for this question: the closest in meaning (semantic) plus a few of the newest, or just the
 * newest if semantic search is unavailable. Always scoped to `weddingId`, which the caller has already verified.
 */
export async function relevantMemories(db: Db, embedder: Embedder | null | undefined, weddingId: string, query: string,
  opts: { k?: number; recent?: number; fallback?: number } = {}): Promise<Recall> {
  const k = opts.k ?? 6, recent = opts.recent ?? 4, fallback = opts.fallback ?? 15
  const newest = async (n: number): Promise<RecalledMemory[]> => {
    if (n <= 0) return []
    const { data, error } = await db.from('ai_memory').select('id,kind,content').eq('wedding_id', weddingId).order('created_at', { ascending: false }).limit(n)
    return error ? [] : (data ?? [])
  }
  try {
    if (!embedder) throw new EmbeddingError('no_embedder')
    await embedPending(db, embedder, { weddingId, limit: 20 })
    const [q] = await embedder([safeText(query, 1000)])
    const { data, error } = await db.rpc('ai_match_memories', { p_wedding: weddingId, p_query: toVectorLiteral(q), p_k: k })
    if (error) throw new EmbeddingError('match_failed')
    const matched = ((data ?? []) as { id: string; kind: string; content: string; similarity: number }[]).map((m) => ({ id: m.id, kind: m.kind, content: m.content, similarity: Math.round(m.similarity * 1000) / 1000 }))
    if (!matched.length) return { mode: 'recent', rows: await newest(fallback) }
    const seen = new Set(matched.map((m) => m.id))
    const extra = (await newest(recent + matched.length)).filter((m) => !seen.has(m.id as string)).slice(0, recent)
    return { mode: 'semantic', rows: [...matched, ...extra] }
  } catch {
    return { mode: 'recent', rows: await newest(fallback) }
  }
}
