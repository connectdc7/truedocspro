import { Link, NavLink } from 'react-router-dom'
import AccountMenu from './AccountMenu'
import SealGraphic from './SealGraphic'
import ScrollJump from './ScrollJump'
import { useAuth } from '../lib/AuthContext'

// Grouped navigation for the whole staff area. Shown as a sidebar on large screens and as a
// scrolling tab bar on small ones. Admin-only items are hidden for regular staff.
function groups(isAdmin) {
  const g = [
    {
      title: 'Today',
      items: [
        { to: '/staff', label: 'Home', end: true },
        { to: '/staff/orders', label: 'Orders' },
        ...(isAdmin
          ? [
              { to: '/staff/alerts', label: 'Alerts' },
              { to: '/staff/courier-requests', label: 'Courier requests' },
              { to: '/notary', label: 'Notary sessions' },
              { to: '/staff/reports', label: 'Reports' },
            ]
          : []),
      ],
    },
  ]
  if (isAdmin) {
    g.push(
      { title: 'People', items: [{ to: '/staff/team', label: 'Team' }] },
      { title: 'Content', items: [{ to: '/staff/blog', label: 'Blog & subscribers' }] },
      {
        title: 'Settings',
        items: [
          { to: '/staff/courier-requests#settings', label: 'Courier rates & platform fee', plain: true },
          { to: '/staff/sos-fees', label: 'SOS fees' },
          { to: '/staff/embassy-fees', label: 'Embassy fees' },
          { to: '/staff/shipping-fees', label: 'Shipping fees' },
        ],
      },
    )
  }
  return g
}

export default function StaffShell({ children }) {
  const { isAdmin } = useAuth()
  const gs = groups(isAdmin)
  const link = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? 'bg-[var(--navy)] text-[var(--parchment)]' : 'text-[var(--ink)] hover:bg-[var(--parchment-dim)]'}`
  const pill = ({ isActive }) =>
    `shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm ${isActive ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] text-[var(--ink)]'}`
  const flat = gs.flatMap((x) => x.items)
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="skip-link">Skip to main content</a>
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--parchment)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <Link to="/staff" className="flex shrink-0 items-center gap-3 whitespace-nowrap">
            <SealGraphic size={36} />
            <span className="font-display text-lg font-semibold tracking-tight text-[var(--ink)]">True Doc <span className="text-[var(--wax)]">Pros</span></span>
            <span className="hidden rounded-full bg-[var(--navy)] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-[var(--parchment)] sm:inline">Staff</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link to="/" className="whitespace-nowrap text-sm text-[var(--ink)]/80 hover:text-[var(--wax)]">View public site</Link>
            <AccountMenu />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
      <div className="mx-auto flex w-full max-w-[90rem] flex-col lg:flex-row">
        <nav aria-label="Staff" className="hidden w-60 shrink-0 border-r border-[var(--line)] px-4 py-8 lg:block">
          <div className="sticky top-20 space-y-6">
            {gs.map((x) => (
              <div key={x.title}>
                <p className="px-3 font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{x.title}</p>
                <ul className="mt-1 space-y-0.5">
                  {x.items.map((i) => (
                    <li key={i.to}>{i.plain ? <Link to={i.to} className={link({ isActive: false })}>{i.label}</Link> : <NavLink to={i.to} end={i.end} className={link}>{i.label}</NavLink>}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
        <nav aria-label="Staff" className="flex gap-2 overflow-x-auto border-b border-[var(--line)] px-4 py-3 lg:hidden">
          {flat.map((i) => i.plain ? <Link key={i.to} to={i.to} className={pill({ isActive: false })}>{i.label}</Link> : <NavLink key={i.to} to={i.to} end={i.end} className={pill}>{i.label}</NavLink>)}
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
        <ScrollJump />
      </div>
      </main>
    </div>
  )
}
