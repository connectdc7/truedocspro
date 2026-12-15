import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'

export default function CourierRoute({ children }) {
  const { user, isCourier, isAdmin, loading, needsMfaVerification, hasMfaEnrolled, mfaChecked, profile } = useAuth()

  if (loading || (isCourier && !mfaChecked)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span className="font-mono text-sm text-[var(--slate)]">Loading…</span>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />
  if (needsMfaVerification) return <Navigate to="/login" replace />
  // Admins can open the courier page as a preview (they only see jobs assigned to their own account)
  if (!isCourier && !isAdmin) return <Navigate to="/portal" replace />
  if (isCourier && !hasMfaEnrolled && !profile?.mfa_exempt) {
    return <Navigate to="/account" replace state={{ mfaRequired: true }} />
  }
  return children
}
