import ProtectedRoute from './ProtectedRoute'
import { useAuth } from '../lib/AuthContext'

// The order form is open to visitors: they create their account at the end of the form.
// Logged-in people go through the normal customer checks.
export default function PublicOrderRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span className="font-mono text-sm text-[var(--slate)]">Loading…</span>
      </div>
    )
  }
  if (!user) return children
  return <ProtectedRoute customerOnly>{children}</ProtectedRoute>
}
