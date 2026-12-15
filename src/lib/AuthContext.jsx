import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { supabase } from './supabaseClient'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [isStaff, setIsStaff] = useState(false)
  const [isCourier, setIsCourier] = useState(false)
  const [isNotary, setIsNotary] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [profile, setProfile] = useState(null) // { full_name, phone, title, email }
  const [needsMfaVerification, setNeedsMfaVerification] = useState(false)
  const [hasMfaEnrolled, setHasMfaEnrolled] = useState(false)
  const [mfaChecked, setMfaChecked] = useState(false)

  const checkMfaLevel = useCallback(async (currentSession) => {
    if (!currentSession) {
      setNeedsMfaVerification(false)
      setHasMfaEnrolled(false)
      setMfaChecked(true)
      return
    }
    const { data: factorsData } = await supabase.auth.mfa.listFactors()
    const verified = factorsData?.totp?.some((f) => f.status === 'verified')
    setHasMfaEnrolled(Boolean(verified))
    setMfaChecked(true)

    if (sessionStorage.getItem('mfa_verified_via_backup')) {
      setNeedsMfaVerification(false)
      return
    }
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setNeedsMfaVerification(Boolean(data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'))
  }, [])

  // Backup codes aren't a real cryptographic Supabase factor, so using one
  // can't elevate the actual session assurance level. This records that
  // verification happened for this browser session (cleared on sign-out),
  // so route guards stop asking again until next login.
  const markMfaVerifiedViaBackupCode = useCallback(() => {
    sessionStorage.setItem('mfa_verified_via_backup', '1')
    setNeedsMfaVerification(false)
  }, [])

  const loadProfile = useCallback(async (userId) => {
    if (!userId) {
      setIsStaff(false)
      setIsCourier(false)
      setIsNotary(false)
      setIsAdmin(false)
      setProfile(null)
      return
    }
    const { data } = await supabase
      .from('profiles')
      .select('is_staff, is_admin, is_courier, is_notary, full_name, phone, title, email, stripe_customer_id, card_brand, card_last4, card_exp_month, card_exp_year, mfa_exempt, quick_note, notify_new_orders, courier_available')
      .eq('id', userId)
      .maybeSingle()
    setIsStaff(Boolean(data?.is_staff))
    setIsCourier(Boolean(data?.is_courier))
    setIsNotary(Boolean(data?.is_notary))
    setIsAdmin(Boolean(data?.is_admin))
    setProfile(data || null)
  }, [])

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      await loadProfile(data.session?.user?.id)
      await checkMfaLevel(data.session)
      if (active) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      setSession(newSession)
      await loadProfile(newSession?.user?.id)
      await checkMfaLevel(newSession)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [loadProfile, checkMfaLevel])

  const refreshMfaStatus = useCallback(async () => {
    const { data } = await supabase.auth.getSession()
    await checkMfaLevel(data.session)
  }, [checkMfaLevel])

  const refreshProfile = useCallback(() => loadProfile(session?.user?.id), [loadProfile, session])

  const value = {
    session,
    user: session?.user ?? null,
    isStaff,
    isCourier,
    isNotary,
    isAdmin,
    profile,
    refreshProfile,
    needsMfaVerification,
    hasMfaEnrolled,
    mfaChecked,
    refreshMfaStatus,
    markMfaVerifiedViaBackupCode,
    loading,
    signOut: () => {
      sessionStorage.removeItem('mfa_verified_via_backup')
      return supabase.auth.signOut()
    },
  }

  // Auto sign-out after 3 minutes of inactivity, while logged in.
  useEffect(() => {
    if (!session) return

    const IDLE_LIMIT_MS = 5 * 60 * 1000
    let timer

    const handleIdle = () => {
      sessionStorage.setItem('idle_logout', '1')
      supabase.auth.signOut()
    }

    const resetTimer = () => {
      clearTimeout(timer)
      timer = setTimeout(handleIdle, IDLE_LIMIT_MS)
    }

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart']
    activityEvents.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }))
    resetTimer()

    return () => {
      clearTimeout(timer)
      activityEvents.forEach((evt) => window.removeEventListener(evt, resetTimer))
    }
  }, [session])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
