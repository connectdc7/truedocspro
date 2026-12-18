import { useState } from 'react'
import { Link } from 'react-router-dom'
import NotaryRequests from '../components/notary/NotaryRequests'
import NotaryAvailability from '../components/notary/NotaryAvailability'
import NotaryEarnings from '../components/notary/NotaryEarnings'
import NotarySettings from '../components/notary/NotarySettings'
import PayoutsCard from '../components/PayoutsCard'
import Layout from '../components/Layout'
import StaffShell from '../components/StaffShell'
import ScrollJump from '../components/ScrollJump'
import { useAuth } from '../lib/AuthContext'

const TABS = [
  ['requests', 'Requests', NotaryRequests],
  ['availability', 'Availability', NotaryAvailability],
  ['earnings', 'Earnings', NotaryEarnings],
  ['settings', 'Profile & settings', NotarySettings],
]

export default function NotaryDashboard() {
  const [tab, setTab] = useState('requests')
  const Active = TABS.find((t) => t[0] === tab)[2]
  const { isAdmin, isStaff } = useAuth()
  const Shell = isAdmin || isStaff ? StaffShell : Layout
  return (
    <Shell>
      {Shell !== StaffShell && <ScrollJump />}
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] p-6 text-white shadow-sm">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full border border-white/10" />
        <p className="relative font-mono text-xs uppercase tracking-widest text-[var(--gold)]">Online notary</p>
        <h1 className="relative mt-1 font-display text-3xl font-semibold text-[var(--gold)]">Notary dashboard</h1>
        <p className="relative mt-2 text-sm text-white/85">Bookings, hours, earnings and settings for remote online notarizations. <Link to="/online-notary" className="text-[var(--gold)] underline">View public page</Link></p>
      </div>
      <div className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
        <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--wax)]">Apostille &amp; embassy legalization</p>
        <p className="mt-2 text-sm text-[var(--ink)]">Notarized a document that needs an apostille or embassy legalization? Submit it to True Doc Pros here and track it through to delivery.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link to="/portal/new" className="rounded-full bg-[var(--wax)] px-5 py-2 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Submit documents</Link>
          <Link to="/portal" className="rounded-full border border-[var(--navy)] px-5 py-2 text-sm font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-white">My submitted orders</Link>
        </div>
      </div>
      <div className="mt-6"><PayoutsCard role="notary" /></div>
      <div role="tablist" className="mt-6 flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-full px-4 py-2 text-sm ${tab === k ? 'bg-[var(--navy)] text-[var(--parchment)]' : 'text-[var(--ink)] hover:bg-[var(--navy)]/10'}`}>{label}</button>
        ))}
      </div>
      <div className="mt-6"><Active /></div>
    </div>
    </Shell>
  )
}
