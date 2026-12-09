import { useState } from 'react'
import { Link } from 'react-router-dom'
import NotaryRequests from '../components/notary/NotaryRequests'
import NotaryAvailability from '../components/notary/NotaryAvailability'
import NotaryEarnings from '../components/notary/NotaryEarnings'
import NotarySettings from '../components/notary/NotarySettings'
import PayoutsCard from '../components/PayoutsCard'

const TABS = [
  ['requests', 'Requests', NotaryRequests],
  ['availability', 'Availability', NotaryAvailability],
  ['earnings', 'Earnings', NotaryEarnings],
  ['settings', 'Profile & settings', NotarySettings],
]

export default function NotaryDashboard() {
  const [tab, setTab] = useState('requests')
  const Active = TABS.find((t) => t[0] === tab)[2]
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Online notary</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-[var(--ink)]">Notary dashboard</h1>
      <p className="mt-2 text-sm text-[var(--slate)]">Bookings, hours, earnings and settings for remote online notarizations. <Link to="/online-notary" className="text-[var(--wax)] underline">View public page</Link></p>
      <div className="mt-6"><PayoutsCard role="notary" /></div>
      <div role="tablist" className="mt-6 flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`rounded-full px-4 py-2 text-sm ${tab === k ? 'bg-[var(--navy)] text-[var(--parchment)]' : 'text-[var(--ink)] hover:bg-[var(--navy)]/10'}`}>{label}</button>
        ))}
      </div>
      <div className="mt-6"><Active /></div>
    </div>
  )
}
