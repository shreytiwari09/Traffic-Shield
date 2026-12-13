// The API's `citations` list is every section retrieval returned, in the same
// order as `context`, not what the answer relied on (a refusal still carries
// eight). "Cited" means the answer names it. Same wording as the server's
// grounding check, plus "Sec" and "Sections 129 and 194D".
const SECTION_MENTION = /\b(?:sections?|sec\.?|rules?)\s+(\d+[a-z]{0,2}(?:\s*(?:,|and|&|\/)\s*\d+[a-z]{0,2}\b)*)/gi

/** The cited sections, once each, with their position in citations/context. */
export function citedIn(answer, citations) {
  const named = new Set()
  for (const match of answer.matchAll(SECTION_MENTION)) {
    for (const n of match[1].match(/\d+[a-z]{0,2}/gi)) named.add(n.toUpperCase())
  }
  const seen = new Set()
  return citations
    .map((c, index) => ({ ...c, index }))
    .filter((c) => {
      const key = `${c.act}|${c.section}`
      if (!c.section || !named.has(String(c.section).toUpperCase()) || seen.has(key)) return false
      seen.add(key)
      return true
    })
}
