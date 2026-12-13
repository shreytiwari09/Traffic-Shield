import { useState } from 'react'

// PDF extraction leaves a hard break at the end of every printed line. Rejoin
// them, keeping the breaks that start a clause.
const reflow = (text) => text.replace(/\n(?!\s*(?:\d*\[?\(|Provided|Explanation|\n))/g, ' ')

const heading = (item) => [item.section && `Section ${item.section}`, item.page && `page ${item.page}`].filter(Boolean).join(', ')

/** The law itself, beside the answer that relied on it. */
export default function SourcePanel({ context, selected, onSelect, onClose, open }) {
  const [copied, setCopied] = useState(null)
  const item = context[selected] || context[0]

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${item.act}, ${heading(item)}\n\n${item.text}\n\nSource: ${item.source_pdf}`)
      setCopied(item)
    } catch {
      // Clipboard blocked: the button simply does not confirm.
    }
  }

  return (
    <aside className={open ? 'source open' : 'source'} aria-label="Legal text">
      <header>
        <div>
          <h3>{item.act}</h3>
          <p>{heading(item)}</p>
        </div>
        <button type="button" className="ghost source-close" onClick={onClose}>Close</button>
      </header>
      <div className="source-text">{reflow(item.text || '')}</div>
      <div className="source-actions">
        <button type="button" className="ghost" onClick={copy}>{copied === item ? 'Copied' : 'Copy'}</button>
        <span>{item.source_pdf}</span>
      </div>
      {context.length > 1 && (
        <>
          <h4>Sections searched for this answer</h4>
          <ul>
            {context.map((c, i) => (
              <li key={i}>
                <button type="button" aria-current={c === item ? 'true' : undefined} onClick={() => onSelect(i)}>
                  {c.act}, {heading(c)}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  )
}
