import { Link, NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import AccountMenu from './AccountMenu'
import SealGraphic from './SealGraphic'

const navLink = ({ isActive }) =>
  `whitespace-nowrap text-[15px] tracking-wide transition-colors ${
    isActive ? 'text-[var(--wax)]' : 'text-[var(--ink)]/80 hover:text-[var(--wax)]'
  }`

export default function Navbar() {
  const { user, isStaff, isAdmin, isCourier, isNotary } = useAuth()
  const [open, setOpen] = useState(false)
  // Couriers and online notaries who are not staff get a workspace menu instead of the public one
  const workspace = Boolean(user) && (isCourier || isNotary) && !isStaff && !isAdmin
  const links = workspace
    ? [
        ...(isNotary ? [{ to: '/notary', label: 'Notary dashboard' }] : []),
        ...(isCourier ? [{ to: '/courier', label: 'My jobs' }] : []),
        { to: '/account', label: 'Account' },
        { to: '/app', label: 'Get the app' },
        { to: '/', label: 'Public site', end: true },
      ]
    : [
        { to: '/services', label: 'Services' },
        { to: '/online-notary', label: 'Online notary' },
        { to: '/courier-service', label: 'Courier' },
        { to: '/countries', label: 'Countries' },
        { to: '/pricing', label: 'Pricing' },
        { to: '/order-status', label: 'Track order' },
        { to: '/contact', label: 'Contact' },
        ...(isStaff || isAdmin ? [{ to: '/staff', label: 'Staff' }] : []),
      ]

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--parchment)]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-4">
        <Link to="/" className="flex shrink-0 items-center gap-3 whitespace-nowrap">
          <SealGraphic size={52} large />
          <span className="logo-entrance font-display text-xl font-semibold tracking-tight text-[var(--ink)]">
            True Doc <span className="text-[var(--wax)]" style={{ filter: 'drop-shadow(0px 0.6px 0.4px rgba(0,0,0,0.25))' }}>Pros</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-4 whitespace-nowrap min-[1100px]:flex xl:gap-5 min-[1400px]:gap-7">
          {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={navLink}>{l.label}</NavLink>)}
          {user ? (
            <>
              {!workspace && (
                <Link to="/portal/new" className="rounded-full bg-[var(--navy)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] transition-colors">
                  Submit a document
                </Link>
              )}
              <AccountMenu />
            </>
          ) : (
            <>
              <NavLink to="/login" className={navLink}>Log in</NavLink>
              <Link
                to="/portal/new"
                className="rounded-full bg-[var(--navy)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] transition-colors"
              >
                Submit a document
              </Link>
            </>
          )}
        </nav>

        <div className="flex items-center gap-3 min-[1100px]:hidden">
          {user && <AccountMenu />}
          <button type="button"
            className="text-[var(--ink)]"
            onClick={() => setOpen(!open)}
            aria-label="Toggle menu"
            aria-expanded={open}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <nav className="flex flex-col gap-1 border-t border-[var(--line)] px-6 py-4 min-[1100px]:hidden">
          {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className="py-2" onClick={() => setOpen(false)}>{l.label}</NavLink>)}
          {user && !workspace && (
            <NavLink to="/portal/new" className="py-2 text-[var(--wax)]" onClick={() => setOpen(false)}>Submit a document</NavLink>
          )}
          {!user && (
            <>
              <NavLink to="/login" className="py-2" onClick={() => setOpen(false)}>Log in</NavLink>
              <NavLink to="/portal/new" className="py-2 text-[var(--wax)]" onClick={() => setOpen(false)}>Submit a document</NavLink>
            </>
          )}
        </nav>
      )}
    </header>
  )
}
