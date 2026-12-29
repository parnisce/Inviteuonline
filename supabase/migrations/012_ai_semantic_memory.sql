-- Nuptera semantic memory: find the saved notes that matter for a question, not just the newest ones.
-- Uses pgvector. Embeddings (384 numbers per note) are produced inside Supabase Edge Functions by the built-in gte-small model,
-- so the text of a couple's notes is not sent to any extra company for this.
-- Supabase stays the source of truth: ai_memory holds the notes; this table is only a search index and can be rebuilt at any time.
-- Safe to re-run. Requires the "vector" extension (available on Supabase; this enables it in the extensions schema).

create extension if not exists vector with schema extensions;

-- ---------- search index (never readable from the browser) ----------
create table if not exists public.ai_memory_embeddings (
  memory_id uuid primary key references public.ai_memory (id) on delete cascade,
  wedding_id uuid not null references public.weddings (id) on delete cascade,
  embedding extensions.vector(384) not null,
  model text not null check (char_length(model) between 1 and 80),
  content_hash text not null,                    -- md5 of the note text this embedding was made from; a changed note is re-embedded
  updated_at timestamptz not null default now()
);
create index if not exists ai_mem_emb_wedding_idx on public.ai_memory_embeddings (wedding_id);
-- A couple has at most a few hundred notes, so searches filter by wedding and compare exactly. That keeps results exact and
-- keeps one wedding's search from ever touching another's rows. (An approximate index would only help at far larger sizes.)

alter table public.ai_memory_embeddings enable row level security;          -- no policies: nobody but the service role can read or write it
revoke all on public.ai_memory_embeddings from anon, authenticated;

-- ---------- which notes still need an embedding (new or edited) ----------
create or replace function public.ai_memories_to_embed(p_wedding uuid default null, p_limit integer default 50)
returns table (id uuid, wedding_id uuid, content text, content_hash text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.wedding_id, m.content, md5(m.content)
  from public.ai_memory m left join public.ai_memory_embeddings e on e.memory_id = m.id
  where (p_wedding is null or m.wedding_id = p_wedding) and (e.memory_id is null or e.content_hash <> md5(m.content))
  order by m.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;
revoke all on function public.ai_memories_to_embed(uuid, integer) from public, anon, authenticated;
grant execute on function public.ai_memories_to_embed(uuid, integer) to service_role;

-- ---------- store one embedding. The wedding comes from the note itself, never from the caller; stale text is rejected ----------
create or replace function public.ai_store_embedding(p_memory uuid, p_embedding extensions.vector, p_model text, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m public.ai_memory;
begin
  select * into m from public.ai_memory where id = p_memory;
  if not found then return false; end if;                                  -- note was deleted meanwhile
  if md5(m.content) <> p_hash then return false; end if;                   -- note was edited meanwhile: the next pass embeds the new text
  insert into public.ai_memory_embeddings (memory_id, wedding_id, embedding, model, content_hash, updated_at)
    values (m.id, m.wedding_id, p_embedding, left(p_model, 80), p_hash, now())
    on conflict (memory_id) do update set embedding = excluded.embedding, model = excluded.model, content_hash = excluded.content_hash, updated_at = now();
  return true;
end $$;
revoke all on function public.ai_store_embedding(uuid, extensions.vector, text, text) from public, anon, authenticated;
grant execute on function public.ai_store_embedding(uuid, extensions.vector, text, text) to service_role;

-- ---------- the notes of ONE wedding that are closest in meaning to a question ----------
create or replace function public.ai_match_memories(p_wedding uuid, p_query extensions.vector, p_k integer default 6)
returns table (id uuid, kind text, content text, source text, similarity double precision, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.kind, m.content, m.source, (1 - (e.embedding operator(extensions.<=>) p_query))::double precision, m.created_at
  from public.ai_memory_embeddings e join public.ai_memory m on m.id = e.memory_id
  where e.wedding_id = p_wedding and m.wedding_id = p_wedding
  order by e.embedding operator(extensions.<=>) p_query
  limit greatest(1, least(coalesce(p_k, 6), 20));
$$;
revoke all on function public.ai_match_memories(uuid, extensions.vector, integer) from public, anon, authenticated;
grant execute on function public.ai_match_memories(uuid, extensions.vector, integer) to service_role;
