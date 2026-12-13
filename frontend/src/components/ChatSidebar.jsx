import Icon from './Icon'

const isToday = (time) => !!time && new Date(time).toDateString() === new Date().toDateString()

export default function ChatSidebar({ chats, activeId, open, onNew, onOpen, onDelete }) {
  const groups = [
    ['Today', chats.filter((c) => isToday(c.updatedAt))],
    ['Earlier', chats.filter((c) => !isToday(c.updatedAt))],
  ].filter(([, list]) => list.length)

  return (
    <aside className={open ? 'sidebar open' : 'sidebar'} aria-label="Chats">
      <button type="button" className="primary chat-new" onClick={onNew}>
        <Icon name="plus" />
        New chat
      </button>
      <div className="chat-groups">
        {groups.map(([label, list]) => (
          <section key={label}>
            <h2>{label}</h2>
            <ul className="chat-list">
              {list.map((chat) => (
                <li key={chat.id} className={chat.id === activeId ? 'active' : ''}>
                  <button
                    type="button"
                    className="chat-item"
                    aria-current={chat.id === activeId ? 'true' : undefined}
                    title={chat.title}
                    onClick={() => onOpen(chat)}
                  >
                    {chat.title}
                  </button>
                  <button type="button" className="chat-delete" aria-label={`Delete chat: ${chat.title}`} onClick={() => onDelete(chat)}>
                    <Icon name="trash" size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {chats.length === 0 && <p className="chat-none">Your chats are saved here. Each one remembers its own conversation.</p>}
      </div>
    </aside>
  )
}
