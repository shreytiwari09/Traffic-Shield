import { useState } from 'react'
import './App.css'
import './shell.css'
import ArchitectureTab from './components/ArchitectureTab'
import ChatTab from './components/ChatTab'
import EvalTab from './components/EvalTab'
import Icon from './components/Icon'
import Logo from './components/Logo'
import MetricsTab from './components/MetricsTab'
import RightsLibraryTab from './components/RightsLibraryTab'

const VIEWS = [
  { key: 'chat', label: 'Chat', icon: 'chat' },
  { key: 'library', label: 'Rights library', icon: 'book' },
  // Separate from 'metrics' on purpose: this one runs a LIVE comparison for one
  // question you type, the other reads the OFFLINE harness's report across the
  // whole question set.
  { key: 'eval', label: 'Evaluation', icon: 'compare' },
  { key: 'metrics', label: 'RAG metrics', icon: 'chart' },
  { key: 'architecture', label: 'How it works', icon: 'flow' },
]

function PageHead({ title, children }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  )
}

export default function App() {
  const [view, setView] = useState('chat')

  return (
    <div className="app">
      <header className="topbar">
        <Logo />
        <nav className="mainnav" aria-label="Main">
          {VIEWS.map((v) => (
            <button type="button" key={v.key} aria-current={view === v.key ? 'page' : undefined} onClick={() => setView(v.key)}>
              <Icon name={v.icon} />
              <span>{v.label}</span>
            </button>
          ))}
        </nav>
      </header>

      <main className="workspace">
        {/* Stays mounted so switching views never cuts off an answer in progress. */}
        <ChatTab hidden={view !== 'chat'} />
        {view !== 'chat' && (
          <div className="page">
            <div className={`page-inner ${view}`}>
              {view === 'library' && (
                <>
                  <PageHead title="Rights library">Read the law itself, grouped by what you are dealing with.</PageHead>
                  <RightsLibraryTab />
                </>
              )}
              {view === 'eval' && (
                <>
                  <PageHead title="Evaluation">One question, answered by raw models and by this app, side by side.</PageHead>
                  <EvalTab />
                </>
              )}
              {view === 'metrics' && <MetricsTab />}
              {view === 'architecture' && <ArchitectureTab />}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
