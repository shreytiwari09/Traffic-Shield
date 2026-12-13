import { useEffect, useRef, useState } from 'react'
import { fetchProviders, resetConversation, restoreConversation, streamAsk } from '../api'
import PipelineTrace from './PipelineTrace'
import ResponseCard from './ResponseCard'
import SourcePanel from './SourcePanel'
import Icon from './Icon'
import { citedIn } from './citations'
import { matchSmartSuggestions } from '../suggestions'
import { addToHistory, getHistory } from '../history'
import { loadChats, newChatId, removeChat, saveChat, toModelMessages } from '../conversation'
import ChatSidebar from './ChatSidebar'

const OPENERS = [
  { icon: 'window', topic: 'Window tint', text: 'The officer says my tint is illegal. Is it?' },
  { icon: 'key', topic: 'Seizure', text: 'Can they seize my licence on the spot?' },
  { icon: 'helmet', topic: 'Helmet', text: 'I was riding without a helmet. How bad is this?' },
  { icon: 'document', topic: 'Documents', text: 'What documents must I actually carry?' },
]

export default function ChatTab({ hidden }) {
  const [drawerOpen, setDrawerOpen] = useState(false) // phones only
  const [chats, setChats] = useState(() => loadChats())
  // The app opens on a blank chat; earlier ones are in the sidebar.
  const [conversationId, setConversationId] = useState(newChatId)
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [provider, setProvider] = useState('ollama')
  const [providers, setProviders] = useState(null) // null = not known yet
  const [events, setEvents] = useState([])
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  // Which law text is shown: null follows the latest answer.
  const [picked, setPicked] = useState(null)
  const stopRef = useRef(null)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  const suggestions = showSuggestions ? matchSmartSuggestions(question, getHistory(), 5) : []

  // Start on a provider that actually works here: on a machine without
  // Ollama, every Ollama question would otherwise fail.
  useEffect(() => {
    fetchProviders().then((info) => {
      if (!info) return
      setProviders(info)
      if (info.default) setProvider(info.default)
    })
  }, [])

  useEffect(() => {
    if (messages.length || busy) bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, events, busy])

  // Stop an in-flight stream if the user navigates away mid-answer, so a
  // CPU-only Ollama turn isn't left streaming into a dead component.
  useEffect(() => () => stopRef.current?.(), [])

  function ask(overrideQuestion) {
    const q = (overrideQuestion ?? question).trim()
    if (!q || busy) return

    addToHistory(q)
    setPicked(null)
    setShowSuggestions(false)
    stopRef.current?.()
    setEvents([])
    setError(null)
    setBusy(true)
    setQuestion('')
    // Saved as it changes, so the chat list only reorders when something is said.
    const asked = [...messages, { role: 'user', content: q }]
    setMessages(asked)
    setChats((prev) => saveChat(prev, conversationId, asked))

    stopRef.current = streamAsk(q, provider, {
      conversationId,
      onEvent: (ev) => setEvents((prev) => [...prev, ev]),
      onDone: (data) => {
        // The whole payload is kept, not just the text: ResponseCard renders
        // this turn's own citations, grounding verdict and retrieved chunks,
        // so every answer stays auditable after later turns are added.
        const answered = [...asked, { role: 'assistant', content: data.answer, result: data }]
        setMessages(answered)
        setChats((prev) => saveChat(prev, conversationId, answered))
        setBusy(false)
        inputRef.current?.focus()
      },
      onError: (message) => {
        setError(message)
        setBusy(false)
        // Drop the user turn that never got an answer — leaving it would make
        // the next follow-up resolve against a question the model never saw.
        setMessages(messages)
        setChats((prev) => (messages.length ? saveChat(prev, conversationId, messages) : removeChat(prev, conversationId)))
      },
    })
  }

  function show(id, nextMessages) {
    stopRef.current?.()
    setPicked(null)
    setDrawerOpen(false)
    setConversationId(id)
    setMessages(nextMessages)
    setEvents([])
    setError(null)
    setBusy(false)
    setQuestion('')
    setShowSuggestions(false)
    inputRef.current?.focus()
  }

  function openChat(chat) {
    if (chat.id === conversationId) return setDrawerOpen(false)
    // Leaving mid-answer can strand a question with no reply; drop it.
    const stored = chat.messages
    show(chat.id, stored.at(-1)?.role === 'user' ? stored.slice(0, -1) : stored)
    // No-op if the server already remembers this chat.
    restoreConversation(chat.id, toModelMessages(stored))
  }

  function deleteChat(chat) {
    if (!window.confirm(`Delete this chat?\n\n${chat.title}`)) return
    setChats((prev) => removeChat(prev, chat.id))
    resetConversation(chat.id)
    if (chat.id === conversationId) show(newChatId(), [])
  }

  const isEmpty = messages.length === 0 && !busy

  // The panel follows the newest answer that actually cites a section; an
  // answer that cites nothing opens it only on request.
  let shown = picked
  if (!shown && !busy) {
    for (let i = messages.length - 1; i >= 0 && !shown; i--) {
      const result = messages[i].result
      if (!result?.context?.length) continue
      const [first] = citedIn(result.answer, result.citations)
      if (first) shown = { message: i, section: first.index, open: false }
      break
    }
  }
  const sourceContext = shown && messages[shown.message]?.result?.context

  const composer = (
      <div className="chat-composer">
        {suggestions.length > 0 && (
          <div className="suggestion-list">
            {suggestions.map((text, i) => (
              <button
                type="button"
                key={i}
                className="suggestion-item"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setShowSuggestions(false)
                  ask(text)
                }}
              >
                {text}
              </button>
            ))}
          </div>
        )}
        <div className="composer-box">
          <textarea
            ref={inputRef}
            rows={2}
            className="question-box"
            aria-label="Your question"
            placeholder={messages.length ? 'Ask a follow-up, e.g. "what if I refuse?"' : 'e.g. Can the officer ask for my RC?'}
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value)
              setShowSuggestions(true)
            }}
            onClick={() => setShowSuggestions(true)}
            // Delayed so a click on a suggestion lands before the list closes.
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                ask()
              }
              if (e.key === 'Escape') setShowSuggestions(false)
            }}
          />
          <div className="row">
            <div className="provider-toggle">
              {['ollama', 'gemini'].map((p) => {
                const unavailable = providers?.[p] && !providers[p].available
                return (
                  <label
                    key={p}
                    className={[provider === p ? 'checked' : '', unavailable ? 'disabled' : ''].join(' ').trim()}
                    title={unavailable ? providers[p].detail : undefined}
                  >
                    <input
                      type="radio"
                      name="provider"
                      value={p}
                      checked={provider === p}
                      disabled={unavailable}
                      onChange={() => setProvider(p)}
                    />
                    <span>
                      {p === 'ollama' ? 'Ollama (Llama 3.1 8B)' : 'Gemini'}
                      {unavailable && (p === 'ollama' ? ': not found' : ': no API key')}
                    </span>
                  </label>
                )
              })}
            </div>
            <button type="button" className="primary" onClick={() => ask()} disabled={busy}>
              {busy ? 'Thinking…' : 'Send'}
              {!busy && <Icon name="send" size={16} />}
            </button>
          </div>
        </div>
        {providers && !providers.default && (
          <p className="provider-hint">
            No answer model is available: start Ollama on this machine, or set GEMINI_API_KEY in .env and
            restart the LLM service.
          </p>
        )}
        {!isEmpty && <p className="composer-note">Not a substitute for a lawyer.</p>}
      </div>
  )

  return (
    <div className="chat-view" hidden={hidden}>
      <ChatSidebar
        chats={chats}
        activeId={conversationId}
        open={drawerOpen}
        onNew={() => show(newChatId(), [])}
        onOpen={openChat}
        onDelete={deleteChat}
      />
      {drawerOpen && <button type="button" className="scrim" aria-label="Close chats" onClick={() => setDrawerOpen(false)} />}

      <section className="chat">
        <div className="chat-mobile-bar">
          <button type="button" className="ghost" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
            Chats ({chats.length})
          </button>
          <button type="button" className="ghost" onClick={() => show(newChatId(), [])} disabled={isEmpty}>
            New chat
          </button>
        </div>
        <div className="chat-scroll">
          <div className="chat-thread">
            {isEmpty && (
              <div className="chat-empty">
                <h1>What's happening at the stop?</h1>
                <p className="chat-lead">
                  Describe it in your own words. You get a straight answer, the exact text of the law it
                  rests on, and a plain "I don't know" when there is no official source.
                </p>
                {composer}
                <div className="chat-openers">
                  {OPENERS.map((o) => (
                    <button type="button" key={o.text} className="chat-opener" onClick={() => ask(o.text)}>
                      <span className="opener-icon"><Icon name={o.icon} size={20} /></span>
                      <span>
                        <b>{o.topic}</b>
                        {o.text}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="chat-disclaimer">
                  Searches 1,317 sections of official Haryana and Indian motor vehicle law. It is not a
                  substitute for a lawyer.
                </p>
              </div>
            )}

            {messages.map((m, i) =>
              m.role === 'user' ? (
                <h2 className="msg-user" key={i}>{m.content}</h2>
              ) : (
                <ResponseCard
                  key={i}
                  result={m.result}
                  onOpenSource={(section) => setPicked({ message: i, section, open: true })}
                />
              )
            )}

            {busy && <PipelineTrace events={events} />}
            {error && <div className="error-box">{error}</div>}
            <div ref={bottomRef} />
          </div>
        </div>
        {!isEmpty && composer}
      </section>

      {sourceContext && (
        <SourcePanel
          context={sourceContext}
          selected={shown.section}
          open={shown.open}
          onSelect={(section) => setPicked({ ...shown, section, open: true })}
          onClose={() => setPicked({ ...shown, open: false })}
        />
      )}
    </div>
  )
}
