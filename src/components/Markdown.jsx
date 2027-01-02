import { Fragment } from 'react'
import { parseMarkdown } from '@/lib/markdown'

function Inline({ nodes }) {
  return nodes.map((n, i) => {
    if (n.t === 'text') return <Fragment key={i}>{n.v}</Fragment>
    if (n.t === 'br') return <br key={i} />
    if (n.t === 'code') return <code key={i} className="rounded bg-sage/60 px-1 py-0.5 text-[0.85em]">{n.v}</code>
    if (n.t === 'b') return <strong key={i} className="font-semibold"><Inline nodes={n.c} /></strong>
    return <em key={i}><Inline nodes={n.c} /></em>
  })
}

function List({ list }) {
  const Tag = list.ordered ? 'ol' : 'ul'
  return (
    <Tag start={list.ordered && list.start !== 1 ? list.start : undefined} className={`${list.ordered ? 'list-decimal' : 'list-disc'} space-y-1 pl-5 marker:text-forest/50`}>
      {list.items.map((it, i) => (
        <li key={i} className="pl-0.5">
          <Inline nodes={it.inline} />
          {it.children.map((c, j) => <div key={j} className="mt-1"><List list={c} /></div>)}
        </li>
      ))}
    </Tag>
  )
}

/** Renders an assistant's reply: bold, italics, lists and paragraphs, as real elements (never as raw HTML). */
export default function Markdown({ text }) {
  const blocks = parseMarkdown(text)
  return (
    <div className="space-y-2.5 break-words">
      {blocks.map((b, i) => {
        if (b.type === 'hr') return <hr key={i} className="border-line" />
        if (b.type === 'list') return <List key={i} list={b} />
        if (b.type === 'h') return <p key={i} className="font-semibold"><Inline nodes={b.inline} /></p>
        return <p key={i}><Inline nodes={b.inline} /></p>
      })}
    </div>
  )
}
