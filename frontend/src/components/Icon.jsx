// One icon set: 24px grid, 1.75 stroke, drawn for this app.
const PATHS = {
  chat: 'M4 5h16v11H9l-5 4z',
  book: 'M12 6C10 4.500 7 4 4 4.500v14c3-.500 6 0 8 1.500 2-1.500 5-2 8-1.500v-14c-3-.500-6 0-8 1.500zm0 0v14',
  compare: 'M12 4v16M6 20h12M5 7h14M5 7l-3 6h6zm14 0l-3 6h6z',
  chart: 'M4 20h16M7 16v-5m5 5V5m5 11V9',
  flow: 'M9 3h6v5H9zM3 16h6v5H3zm12 0h6v5h-6zM12 8v4M6 16v-4h12v4',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M10 7V4h4v3m-8 0 1 13h10l1-13M10 11v5m4-5v5',
  send: 'M5 12h14m-6-6 6 6-6 6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4 4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6',
  badge: 'M12 3l8 3v5c0 5-3.500 8.500-8 10-4.500-1.500-8-5-8-10V6zM9 12l2 2 4-4',
  document: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6m-6 4h6',
  signal: 'M8 3h8v18H8zM12 7v.010M12 12v.010M12 17v.010',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6',
  helmet: 'M4 16v-3a8 8 0 0 1 16 0v3zM12 16v-4h8M4 19h16',
  window: 'M4 18l3-11h10l3 11zM12 7v11',
  key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm3 1 8-8m-3 3 3 3',
  back: 'M19 12H5m6-6-6 6 6 6',
}

export default function Icon({ name, size = 18 }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
