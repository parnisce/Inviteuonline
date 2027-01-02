// The agent loop: model → (tool calls → results)* → final text. Pure orchestration; model and tools are injected.
import type { Block, Msg, Provider, ToolDef } from './provider.ts'

export type Tool = { def: ToolDef; run: (args: Record<string, unknown>) => Promise<unknown> }
export type LoopResult = { text: string; inputTokens: number; outputTokens: number; costUsd?: number; toolTrace: { name: string; ok: boolean }[]; steps: number; hitLimit: boolean }

const MAX_TOOL_RESULT_CHARS = 12000

export async function runAgent(o: { provider: Provider; model: string; system: string; history: Msg[]; tools: Tool[]; maxSteps?: number; maxToolCalls?: number; maxTokens?: number }): Promise<LoopResult> {
  const byName = new Map(o.tools.map((t) => [t.def.name, t]))
  const messages: Msg[] = [...o.history]
  const trace: { name: string; ok: boolean }[] = []
  let inTok = 0, outTok = 0, calls = 0, cost: number | undefined
  const maxSteps = o.maxSteps ?? 5, maxCalls = o.maxToolCalls ?? 8
  for (let step = 1; step <= maxSteps; step++) {
    const r = await o.provider({ model: o.model, system: o.system, messages, tools: o.tools.map((t) => t.def), maxTokens: o.maxTokens })
    inTok += r.inputTokens; outTok += r.outputTokens
    if (typeof r.costUsd === 'number') cost = (cost ?? 0) + r.costUsd
    const text = r.content.filter((b): b is Extract<Block, { type: 'text' }> => b.type === 'text').map((b) => b.text).join('\n').trim()
    const uses = r.content.filter((b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use')
    if (r.stopReason !== 'tool_use' || !uses.length) return { text: text || 'I could not put together an answer. Please try rephrasing.', inputTokens: inTok, outputTokens: outTok, costUsd: cost, toolTrace: trace, steps: step, hitLimit: false }
    messages.push({ role: 'assistant', content: r.content })
    const results: Block[] = []
    for (const u of uses) {
      const tool = byName.get(u.name)           // a tool the agent was not given simply does not exist
      let out: string, ok = true
      if (!tool) { out = JSON.stringify({ error: 'unknown_tool' }); ok = false }
      else if (++calls > maxCalls) { out = JSON.stringify({ error: 'tool_call_limit_reached' }); ok = false }
      else {
        try { out = JSON.stringify((await tool.run((u.input && typeof u.input === 'object' ? u.input : {}) as Record<string, unknown>)) ?? null) }
        catch (e) { out = JSON.stringify({ error: (e as Error).message?.slice(0, 200) || 'tool_failed' }); ok = false }
      }
      if (out.length > MAX_TOOL_RESULT_CHARS) out = out.slice(0, MAX_TOOL_RESULT_CHARS) + '…[truncated]'
      trace.push({ name: u.name, ok })
      results.push({ type: 'tool_result', tool_use_id: u.id, content: out, is_error: ok ? undefined : true })
    }
    messages.push({ role: 'user', content: results })
  }
  return { text: 'I reached my step limit before finishing. Please ask a narrower question.', inputTokens: inTok, outputTokens: outTok, costUsd: cost, toolTrace: trace, steps: maxSteps, hitLimit: true }
}
