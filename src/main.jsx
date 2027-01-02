import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { enforceRemember } from './lib/auth'
import { initAnalytics } from './lib/analytics'
import ErrorBoundary, { reloadOnceForNewRelease } from './components/ErrorBoundary'

// A new release removes the old script files; recover from the failed download with one automatic reload.
window.addEventListener('vite:preloadError', (e) => { if (reloadOnceForNewRelease()) e.preventDefault() })

enforceRemember()
initAnalytics()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
)
