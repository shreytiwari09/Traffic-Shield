// The persona is conversational now (no fixed heading template), but models
// still reach for **bold** to stress a provision or an amount — render those
// as real emphasis rather than showing the literal asterisks.
export default function renderAnswer(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**')
      ? <b key={i}>{part.slice(2, -2)}</b>
      : <span key={i}>{part}</span>
  )
}
