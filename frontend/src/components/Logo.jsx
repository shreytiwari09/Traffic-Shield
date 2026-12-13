// Keep in step with assets/logo/mark.svg and public/favicon.svg.
export default function Logo() {
  return (
    <div className="brand">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path className="brand-shield" d="M32 3 57 12v18c0 15.5-10.5 26.5-25 31C17.5 56.5 7 45.5 7 30V12z" />
        <path className="brand-road" d="M27 17h-4L13 46h9zM37 17h4l10 29h-9zM30 17h4l.3 6h-4.6zM29.3 28h5.4l.5 8h-6.4zM28.5 42h7l.7 11h-8.4z" />
      </svg>
      <div>
        <b>Traffic Shield</b>
        <small>Haryana legal assistant</small>
      </div>
    </div>
  )
}
