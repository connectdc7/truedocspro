import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import StaffShell from '../components/StaffShell'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'

// Admin inbox for everything the site flags: new paid orders and bookings, refunds, payout problems, contact messages,
// new accounts, access changes, courier declines. The same items are emailed to the owner within a minute.
const KIND = {
  order_paid: ['New order', 'bg-emerald-100 text-emerald-900'],
  booking_paid: ['Booking', 'bg-emerald-100 text-emerald-900'],
  booking_cancelled: ['Cancelled', 'bg-amber-100 text-amber-900'],
  courier_cancelled: ['Cancelled', 'bg-amber-100 text-amber-900'],
  courier_declined: ['Courier', 'bg-amber-100 text-amber-900'],
  refund: ['Refund', 'bg-sky-100 text-sky-900'],
  payout_error: ['Payout problem', 'bg-red-100 text-red-900'],
  contact: ['Message', 'bg-indigo-100 text-indigo-900'],
  signup: ['New account', 'bg-slate-100 text-slate-800'],
  subscriber: ['Subscriber', 'bg-slate-100 text-slate-800'],
  role_change: ['Access', 'bg-red-100 text-red-900'],
  stripe: ['Stripe', 'bg-red-100 text-red-900'],
  test: ['Test', 'bg-slate-100 text-slate-800'],
}
const FILTERS = [
  ['all', 'All'],
  ['unread', 'Unread'],
  ['orders', 'Orders and bookings', ['order_paid', 'booking_paid', 'booking_cancelled', 'courier_cancelled', 'courier_declined']],
  ['money', 'Money', ['refund', 'payout_error', 'stripe']],
  ['people', 'People', ['contact', 'signup', 'subscriber', 'role_change']],
]

function when(ts) {
  const d = new Date(ts)
  return d.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'
}

export default function StaffAlerts() {
  useDocumentHead({ title: 'Alerts', description: 'Admin alerts', path: '/staff/alerts', noindex: true })
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('admin_alerts').select('*').order('created_at', { ascending: false }).limit(300)
    if (e) setError(e.message)
    else setRows(data || [])
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  async function setRead(ids, read) {
    if (!ids.length) return
    const { error: e } = await supabase.rpc('admin_alerts_set_read', { p_ids: ids, p_read: read })
    if (e) return setError(e.message)
    setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, read_at: read ? new Date().toISOString() : null } : r)))
  }

  const def = FILTERS.find((f) => f[0] === filter)
  const shown = rows.filter((r) => (filter === 'all' ? true : filter === 'unread' ? !r.read_at : def[2].includes(r.kind)))
  const unread = rows.filter((r) => !r.read_at)

  return (
    <StaffShell>
      <section className="border-b border-[var(--line)] px-6 pb-6 pt-8">
        <div className="mx-auto flex max-w-4xl flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Admin</p>
            <h1 className="font-display mt-1 text-3xl font-semibold text-[var(--ink)]">Alerts</h1>
            <p className="mt-1 text-sm text-[var(--slate)]">Everything the site flags. Click an alert to open the record and edit it. The same alerts are emailed to you within a minute.</p>
          </div>
          {unread.length > 0 && (
            <button type="button" onClick={() => setRead(unread.map((r) => r.id), true)} className="rounded-full border border-[var(--line)] px-4 py-2 text-sm text-[var(--ink)] hover:border-[var(--wax)]">
              Mark all {unread.length} as read
            </button>
          )}
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-6 py-6">
        <div className="mb-5 flex flex-wrap gap-2">
          {FILTERS.map(([k, label]) => (
            <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full px-4 py-1.5 text-sm ${filter === k ? 'bg-[var(--navy)] text-white' : 'border border-[var(--line)] text-[var(--ink)] hover:border-[var(--wax)]'}`}>
              {label}{k === 'unread' && unread.length ? ` (${unread.length})` : ''}
            </button>
          ))}
        </div>
        {error && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
        {loading ? (
          <p className="font-mono text-sm text-[var(--slate)]">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-[var(--line)] bg-white/40 p-8 text-center text-sm text-[var(--slate)]">Nothing here yet.</p>
        ) : (
          <ul className="space-y-3">
            {shown.map((a) => {
              const [label, tone] = KIND[a.kind] || [a.kind, 'bg-slate-100 text-slate-800']
              return (
                <li key={a.id} className={`rounded-2xl border p-4 ${a.read_at ? 'border-[var(--line)] bg-white/30' : 'border-[var(--wax)]/50 bg-white/70'}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${tone}`}>{label}</span>
                    {!a.read_at && <span className="h-2 w-2 rounded-full bg-[var(--wax)]" aria-label="Unread" />}
                    <span className="ml-auto font-mono text-[11px] text-[var(--slate)]">{when(a.created_at)}</span>
                  </div>
                  <p className="mt-2 font-medium text-[var(--ink)]">{a.title}</p>
                  {a.body && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--slate)]">{a.body}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                    {a.link && /^https?:/.test(a.link) && (
                      <a href={a.link} target="_blank" rel="noopener noreferrer" onClick={() => !a.read_at && setRead([a.id], true)} className="rounded-full bg-[var(--wax)] px-4 py-1.5 font-medium text-[var(--parchment)]">Open in Stripe</a>
                    )}
                    {a.link && !/^https?:/.test(a.link) && a.link !== '/staff/alerts' && (
                      <Link to={a.link} onClick={() => !a.read_at && setRead([a.id], true)} className="rounded-full bg-[var(--wax)] px-4 py-1.5 font-medium text-[var(--parchment)]">Open and edit</Link>
                    )}
                    {a.meta?.email && (
                      <a href={`mailto:${a.meta.email}?subject=${encodeURIComponent('Re: your message to True Doc Pros')}`} onClick={() => !a.read_at && setRead([a.id], true)} className="rounded-full bg-[var(--wax)] px-4 py-1.5 font-medium text-[var(--parchment)]">Reply to {a.meta.email}</a>
                    )}
                    <button type="button" onClick={() => setRead([a.id], !a.read_at)} className="text-[var(--slate)] underline">{a.read_at ? 'Mark unread' : 'Mark read'}</button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </StaffShell>
  )
}
