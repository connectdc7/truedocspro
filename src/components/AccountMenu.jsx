import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'
import { getContextualMenu } from '../lib/sealMenu'
import { supabase } from '../lib/supabaseClient'
import useInstallPrompt from '../lib/useInstallPrompt'

export default function AccountMenu() {
  const { user, isStaff, isAdmin, isCourier, isNotary, profile, signOut, refreshProfile } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [editingNote, setEditingNote] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const wrapRef = useRef(null)
  const menuRef = useRef(null)
  const { canInstallDirectly, isStandalone, promptInstall } = useInstallPrompt()

  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!open) setEditingNote(false)
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleClick = (e) => {
      if (
        wrapRef.current && !wrapRef.current.contains(e.target) &&
        menuRef.current && !menuRef.current.contains(e.target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  if (!user) return null

  const menu = getContextualMenu(location.pathname, { isStaff, isAdmin, isCourier, isNotary })
  const items = menu.items.filter((item) => item.to !== location.pathname && !(item.to === '/app' && isStandalone))

  const handleSignOut = async () => {
    await signOut()
    setOpen(false)
    navigate('/')
  }

  const handleItemClick = async (item, e) => {
    if (item.to === '/app' && canInstallDirectly) {
      e.preventDefault()
      await promptInstall()
      setOpen(false)
      return
    }
    setOpen(false)
  }

  const startEditingNote = () => {
    setNoteDraft(profile?.quick_note || '')
    setEditingNote(true)
  }

  const handleSaveNote = async () => {
    setSavingNote(true)
    const { error } = await supabase.rpc('update_own_quick_note', { new_note: noteDraft || null })
    setSavingNote(false)
    if (!error) {
      refreshProfile()
      setEditingNote(false)
    }
  }

  const handleClick = () => setOpen((o) => !o)

  const first = (profile?.full_name || user.email || '?').trim().split(/\s+/)[0]
  const initials = (profile?.full_name || user.email || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

  return (
    <div ref={wrapRef} className="relative z-[60]">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Account menu"
        aria-expanded={open}
        className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-white/60 py-1 pl-1 pr-3 hover:border-[var(--wax)] transition-colors"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--navy)] text-xs font-semibold text-[var(--brass)]">{initials}</span>
        <span className="hidden max-w-[110px] truncate text-sm font-medium text-[var(--ink)] sm:inline">{first}</span>
        <svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none' }}>
          <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          ref={menuRef}
          className="absolute right-0 top-[48px] w-72 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--parchment)] shadow-xl"
        >
          <div className="border-b border-[var(--line)] bg-[var(--parchment-dim)] px-4 py-3">
            <p className="font-display text-sm font-semibold text-[var(--ink)]">
              {profile?.full_name || 'Your account'}
            </p>
            {isStaff && profile?.title && (
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--brass)]">{profile.title}</p>
            )}
            <p className="mt-1.5 text-xs text-[var(--slate)]">
              <a href={`mailto:${profile?.email || user.email}`} className="hover:text-[var(--wax)] hover:underline">
                {profile?.email || user.email}
              </a>
            </p>
            <p className="text-xs text-[var(--slate)]">
              {profile?.phone || (
                <Link to="/account" onClick={() => setOpen(false)} className="text-[var(--wax)] hover:underline">
                  Add a phone number
                </Link>
              )}
            </p>
          </div>

          <Link
            to="/account"
            onClick={() => setOpen(false)}
            className="block px-4 py-2.5 text-sm text-[var(--ink)] hover:bg-[var(--wax)]/10 hover:text-[var(--wax)] transition-colors"
          >
            Account settings
          </Link>

          {editingNote ? (
            <div className="border-t border-[var(--line)] bg-[var(--parchment-dim)] px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Your note</p>
              <textarea
                autoFocus
                rows={4}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder="Type or paste anything you want to keep close at hand…"
                className="mt-1.5 w-full rounded-lg border border-[var(--line)] bg-white/80 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]"
              />
              <div className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleSaveNote() }}
                  disabled={savingNote}
                  className="rounded-full bg-[var(--navy)] px-4 py-1.5 text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax)] transition-colors disabled:opacity-50"
                >
                  {savingNote ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setEditingNote(false) }}
                  className="text-xs text-[var(--slate)] hover:text-[var(--wax)]"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : profile?.quick_note ? (
            <div className="border-t border-[var(--line)] bg-[var(--parchment-dim)] px-4 py-3">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Your note</p>
              <p className="mt-1.5 max-h-32 overflow-y-auto whitespace-pre-wrap text-sm text-[var(--ink)]">
                {profile.quick_note}
              </p>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); startEditingNote() }}
                className="mt-1.5 text-xs text-[var(--wax)] hover:underline"
              >
                Edit note
              </button>
            </div>
          ) : (
            <div className="border-t border-[var(--line)] bg-[var(--parchment-dim)] px-4 py-3">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); startEditingNote() }}
                className="text-xs text-[var(--wax)] hover:underline"
              >
                + Add a quick note
              </button>
            </div>
          )}

          {menu.section && (
            <p className="border-y border-[var(--line)] px-4 py-2 font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">
              {menu.section}
            </p>
          )}
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={(e) => handleItemClick(item, e)}
              className="block px-4 py-2.5 text-sm text-[var(--ink)] hover:bg-[var(--wax)]/10 hover:text-[var(--wax)] transition-colors"
            >
              {item.to === '/app' && canInstallDirectly ? 'Install app' : item.label}
            </Link>
          ))}

          <button
            type="button"
            onClick={handleSignOut}
            className="block w-full border-t border-[var(--line)] px-4 py-2.5 text-left text-sm text-[var(--wax)] hover:bg-[var(--wax)]/10 transition-colors"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}
