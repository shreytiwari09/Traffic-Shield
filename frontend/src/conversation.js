// The browser's list of chats, like the sidebar in ChatGPT.
//
// Each chat has an id that is also its LangGraph thread on the server (see
// orchestration_service/conversation.py), which holds that chat's memory. A
// question sends only the id: the progress stream is an SSE GET, so a whole
// transcript would not fit in the URL. The list and the visible messages live
// here, per browser, because the app has no sign-in to tell users apart.

const CHATS_KEY = 'traffic-shield:chats'
// Single-chat storage from before there was a list; folded in once.
const OLD_ID_KEY = 'traffic-shield:conversation-id'
const OLD_TRANSCRIPT_KEY = 'traffic-shield:transcript'
const MAX_CHATS = 30

export function newChatId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const titleOf = (messages) => messages.find((m) => m.role === 'user')?.content || 'New chat'

function write(chats) {
  // Answers carry their retrieved law text, so the quota can fill up: drop the
  // oldest chats until the rest fit.
  for (let keep = Math.min(chats.length, MAX_CHATS); keep >= 0; keep--) {
    try {
      localStorage.setItem(CHATS_KEY, JSON.stringify(chats.slice(0, keep)))
      return
    } catch {
      // try again with one chat fewer
    }
  }
}

/** Newest first. */
export function loadChats() {
  try {
    const chats = JSON.parse(localStorage.getItem(CHATS_KEY) || '[]')
    const old = JSON.parse(localStorage.getItem(OLD_TRANSCRIPT_KEY) || '[]')
    if (old.length) {
      const id = localStorage.getItem(OLD_ID_KEY) || newChatId()
      chats.unshift({ id, title: titleOf(old), messages: old })
      write(chats)
    }
    localStorage.removeItem(OLD_TRANSCRIPT_KEY)
    localStorage.removeItem(OLD_ID_KEY)
    return Array.isArray(chats) ? chats : []
  } catch {
    // Private window or blocked storage: chats last for this page view only.
    return []
  }
}

/** Save one chat and move it to the top. Returns the new list. */
export function saveChat(chats, id, messages) {
  const next = [{ id, title: titleOf(messages), messages, updatedAt: Date.now() }, ...chats.filter((c) => c.id !== id)]
  write(next)
  return next
}

export function removeChat(chats, id) {
  const next = chats.filter((c) => c.id !== id)
  write(next)
  return next
}

/** The transcript reduced to what the model needs: role + text, nothing else. */
export function toModelMessages(messages) {
  return messages
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content)
    .map((m) => ({ role: m.role, content: m.content }))
    .slice(-12) // MAX_TURNS on the server
}
