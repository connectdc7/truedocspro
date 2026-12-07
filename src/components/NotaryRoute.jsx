import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'

// The online notary and admins only; two-step verification is required.
export default function NotaryRoute({ children }) {
  const { user, isNotary, isAdmin, loading, needsMfaVerification, hasMfaEnrolled, mfaChecked, profile } = useAuth()
  const allowed = isNotary || isAdmin

  if (loading || (allowed && !mfaChecked)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span className="font-mono text-sm text-[var(--slate)]">Loading…</span>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (needsMfaVerification) return <Navigate to="/login" replace />
  if (!allowed) return <Navigate to="/portal" replace />
  if (!hasMfaEnrolled && !profile?.mfa_exempt) {
    return <Navigate to="/account" replace state={{ mfaRequired: true }} />
  }
  return children
}
