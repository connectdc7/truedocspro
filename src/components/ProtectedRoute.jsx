import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'

// customerOnly: customer pages (orders, new order). Couriers and online notaries use their own portal
// instead, so they are sent there; staff and admins can still open these pages.
export default function ProtectedRoute({ children, customerOnly = false }) {
  const { user, loading, needsMfaVerification, isCourier, isNotary, isStaff, isAdmin } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span className="font-mono text-sm text-[var(--slate)]">Loading…</span>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (needsMfaVerification) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (customerOnly && !isStaff && !isAdmin) {
    if (isCourier) return <Navigate to="/courier" replace />
    if (isNotary) return <Navigate to="/notary" replace />
  }

  return children
}
