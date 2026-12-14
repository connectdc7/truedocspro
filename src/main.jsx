import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './lib/AuthContext'
import ErrorBoundary from './components/ErrorBoundary'

// After a new version goes live, an open tab can ask for a page file that no longer exists.
// Reload once to pick up the new version instead of showing a blank page.
window.addEventListener('vite:preloadError', () => {
  try {
    if (sessionStorage.getItem('tdp_reloaded')) return
    sessionStorage.setItem('tdp_reloaded', '1')
  } catch { /* ignore */ }
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
