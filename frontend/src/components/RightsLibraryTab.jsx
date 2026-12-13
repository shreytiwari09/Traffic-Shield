import { useEffect, useState } from 'react'
import { fetchCategories, fetchCategorySections } from '../api'
import Icon from './Icon'

// Keyed on the slugs in retrieval_service/categories.py.
const ICONS = {
  'driver-rights': 'user',
  'police-powers': 'badge',
  'documents-required': 'document',
  'traffic-signals': 'signal',
  'challans-fines': 'receipt',
}

function SectionCard({ section }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className={expanded ? 'section-row open' : 'section-row'}>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
        <b>Section {section.section}</b>
        <span>{section.title}</span>
        <small>{section.act}, page {section.page}</small>
      </button>
      {expanded && <div className="section-text">{section.content}</div>}
    </div>
  )
}

export default function RightsLibraryTab() {
  const [categories, setCategories] = useState(null)
  const [active, setActive] = useState(null)
  const [sections, setSections] = useState(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetchCategories()
      .then((data) => setCategories(data.categories))
      .catch((e) => setError(e.message))
  }, [])

  async function openCategory(cat) {
    setActive(cat)
    setSections(null)
    setQuery('')
    setError(null)
    setLoading(true)
    try {
      const data = await fetchCategorySections(cat.slug)
      setSections(data.sections)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  if (error && !categories) return <div className="error-box">{error}. Is the backend running?</div>
  if (!categories) return <p className="loading">Loading the rights library…</p>

  if (!active) {
    return (
      <div className="category-grid">
        {categories.map((cat) => (
          <button type="button" className="category-card" key={cat.slug} onClick={() => openCategory(cat)}>
            <span className="category-icon"><Icon name={ICONS[cat.slug] || 'book'} size={24} /></span>
            <b>{cat.label}</b>
            <small>{cat.entity_names.join(', ')}</small>
          </button>
        ))}
      </div>
    )
  }

  const needle = query.trim().toLowerCase()
  const shown = (sections || []).filter(
    (s) => !needle || `${s.section} ${s.title} ${s.act} ${s.content}`.toLowerCase().includes(needle)
  )

  return (
    <div>
      <button type="button" className="ghost back" onClick={() => setActive(null)}>
        <Icon name="back" size={15} />
        All categories
      </button>
      <h2 className="category-title">{active.label}</h2>
      {loading && <p className="loading">Loading sections…</p>}
      {error && <div className="error-box">{error}</div>}
      {sections && (
        <>
          <label className="section-search">
            <Icon name="search" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search these sections" aria-label="Search these sections" />
            <span>{shown.length} of {sections.length}</span>
          </label>
          {shown.map((s) => (
            <SectionCard section={s} key={s.id} />
          ))}
          {shown.length === 0 && <p className="loading">No section here mentions that.</p>}
        </>
      )}
    </div>
  )
}
