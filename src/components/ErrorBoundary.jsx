import { Component } from 'react'

// Last line of defence: if a page crashes while rendering, guests and couples see a calm message with a way out
// instead of a blank screen. A failed download of a page's code right after a new release (the old file is gone)
// is recovered automatically with one reload.
const RELOAD_FLAG = 'ea-chunk-reload'
export const isChunkError = (e) => /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(String(e?.message ?? e))

export function reloadOnceForNewRelease() {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG)) return false
    sessionStorage.setItem(RELOAD_FLAG, '1')
  } catch { return false }
  window.location.reload()
  return true
}

export default class ErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error) {
    if (isChunkError(error) && reloadOnceForNewRelease()) return
    console.error(error) // visible in the browser console for support
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <main role="alert" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', background: '#F8F5EE', color: '#102F26', fontFamily: 'Georgia, serif', textAlign: 'center' }}>
        <div style={{ maxWidth: '28rem' }}>
          <p style={{ letterSpacing: '.3em', fontSize: '.7rem', textTransform: 'uppercase', color: '#9B7B4B' }}>EverAfter</p>
          <h1 style={{ fontSize: '2.2rem', margin: '.6rem 0' }}>Something went wrong</h1>
          <p style={{ fontFamily: 'system-ui, sans-serif', lineHeight: 1.6, opacity: .8 }}>This page hit an unexpected problem. Your saved work is safe. Reloading usually fixes it.</p>
          <div style={{ marginTop: '1.5rem', display: 'flex', gap: '.75rem', justifyContent: 'center', flexWrap: 'wrap', fontFamily: 'system-ui, sans-serif' }}>
            <button type="button" onClick={() => window.location.reload()} style={{ background: '#102F26', color: '#FFFEFA', border: 0, borderRadius: 6, padding: '.7rem 1.4rem', fontWeight: 600, cursor: 'pointer' }}>Reload the page</button>
            <a href="/" style={{ border: '1px solid #102F26', color: '#102F26', borderRadius: 6, padding: '.7rem 1.4rem', fontWeight: 600, textDecoration: 'none' }}>Go to the homepage</a>
          </div>
        </div>
      </main>
    )
  }
}
