import { Navigate } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'

export default function CourierRoute({ children }) {
  const { user, isCourier, loading, needsMfaVerification, hasMfaEnrolled, mfaChecked, profile } = useAuth()

  if (loading || (isCourier && !mfaChecked)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <span className="font-mono text-sm text-[var(--slate)]">Loading…</span>
      </div>
    )
  }

  if (!user) return <Navigate to="/login" replace />
  if (needsMfaVerification) return <Navigate to="/login" replace />
  if (!isCourier) return <Navigate to="/portal" replace />
  if (!hasMfaEnrolled && !profile?.mfa_exempt) {
    return <Navigate to="/account" replace state={{ mfaRequired: true }} />
  }
  return children
}
