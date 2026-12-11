import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import StaffShell from '../components/StaffShell'
import { supabase } from '../lib/supabaseClient'
import { fmtPickup } from '../lib/courier'
import { usdExact, fmtWhen, STATUS_TEXT } from '../lib/ron'

const JOB_STATUS = { offered: 'Offered', declined: 'Declined', assigned: 'Assigned', en_route: 'On the way', picked_up: 'Picked up', completed: 'Delivered', cancelled: 'Cancelled' }
const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm outline-none focus:border-[var(--wax)]'
const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'

export default function StaffTeamMember() {
  const { id } = useParams()
  const [p, setP] = useState(null)
  const [form, setForm] = useState({ full_name: '', phone: '' })
  const [jobs, setJobs] = useState([])
  const [bookings, setBookings] = useState([])
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    (async () => {
      const { data, error: e } = await supabase.from('profiles').select('*').eq('id', id).maybeSingle()
      if (e || !data) { setError(e?.message || 'Team member not found.'); setLoading(false); return }
      setP(data)
      setForm({ full_name: data.full_name || '', phone: data.phone || '' })
      if (data.is_courier) {
        const { data: j } = await supabase
          .from('courier_jobs')
          .select('id, status, job_type, scheduled_for, completed_at, created_at, address, location_name, courier_requests(item_description, pickup_address, dropoff_address, pickup_date, pickup_window, contact_name), orders(document_name, service)')
          .eq('courier_id', id)
          .order('created_at', { ascending: false })
          .limit(100)
        setJobs(j || [])
      }
      if (data.is_notary) {
        const { data: b } = await supabase.from('ron_requests').select('*').in('status', ['booked', 'completed', 'no_show']).order('slot_start', { ascending: false }).limit(50)
        setBookings(b || [])
      }
      setLoading(false)
    })()
  }, [id])

  async function save(e) {
    e.preventDefault()
    setMsg(''); setError('')
    const { error: err } = await supabase.from('profiles').update({ full_name: form.full_name.trim() || null, phone: form.phone.trim() || null }).eq('id', id)
    if (err) setError(err.message)
    else setMsg('Saved.')
  }

  const active = jobs.filter((j) => ['assigned', 'en_route', 'picked_up'].includes(j.status))
  const done = jobs.filter((j) => j.status === 'completed')
  const jobTitle = (j) => j.courier_requests?.item_description || j.orders?.document_name || j.job_type.replace(/_/g, ' ')
  const jobRoute = (j) => (j.courier_requests ? `${j.courier_requests.pickup_address} → ${j.courier_requests.dropoff_address}` : j.address || j.location_name || '')
  const jobWhen = (j) => (j.courier_requests?.pickup_date ? fmtPickup(j.courier_requests.pickup_date, j.courier_requests.pickup_window) : j.scheduled_for ? new Date(j.scheduled_for).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '')

  const upcoming = bookings.filter((b) => b.status === 'booked' && new Date(b.slot_start) > new Date())
  const completed = bookings.filter((b) => b.status === 'completed')

  return (
    <StaffShell>
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link to="/staff/team" className="font-mono text-xs uppercase tracking-widest text-[var(--wax)] hover:underline">← Team</Link>
        {loading && <p className="mt-6 font-mono text-sm text-[var(--slate)]">Loading…</p>}
        {error && <p role="alert" className="mt-6 text-sm text-[var(--wax)]">{error}</p>}
        {p && (
          <>
            <h1 className="font-display mt-3 text-3xl font-semibold text-[var(--ink)]">{p.full_name || p.email}</h1>
            <div className="mt-2 flex flex-wrap gap-2">
              {p.is_courier && <span className="rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">Courier</span>}
              {p.is_notary && <span className="rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">Online notary</span>}
              {p.is_admin && <span className="rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">Admin</span>}
              {p.is_staff && !p.is_admin && <span className="rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">Staff</span>}
            </div>

            <form onSubmit={save} className="mt-6 grid gap-4 rounded-2xl border border-[var(--line)] bg-white/40 p-6 sm:grid-cols-2">
              <label><span className={lab}>Name</span><input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={input} /></label>
              <label><span className={lab}>Phone</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={input} /></label>
              <div className="text-sm text-[var(--ink)]"><span className={lab}>Email</span><p className="mt-2"><a href={`mailto:${p.email}`} className="text-[var(--wax)] underline">{p.email}</a></p></div>
              <div className="text-sm text-[var(--ink)]"><span className={lab}>Joined</span><p className="mt-2">{p.created_at ? new Date(p.created_at).toLocaleDateString('en-US', { dateStyle: 'medium' }) : '—'}</p></div>
              <div className="flex items-center gap-4 sm:col-span-2">
                <button className="rounded-full bg-[var(--wax)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Save</button>
                {msg && <span className="text-sm">{msg}</span>}
              </div>
            </form>

            {p.is_courier && (
              <section className="mt-8">
                <div className="flex items-end justify-between">
                  <h2 className="font-display text-xl font-semibold text-[var(--ink)]">Courier portal</h2>
                  <Link to="/staff/courier-requests" className="text-xs text-[var(--wax)] underline">Dispatch board</Link>
                </div>
                <p className="mt-1 text-sm text-[var(--slate)]">What this courier sees in their jobs list (read-only).</p>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[['Active', active.length], ['Delivered', done.length], ['Total', jobs.length]].map(([l, n]) => (
                    <div key={l} className="rounded-2xl border border-[var(--line)] bg-white/40 p-4"><p className="font-display text-3xl font-semibold text-[var(--ink)]">{n}</p><p className={lab}>{l}</p></div>
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  {jobs.length === 0 && <p className="text-sm text-[var(--slate)]">No jobs assigned yet.</p>}
                  {jobs.map((j) => (
                    <div key={j.id} className="rounded-xl border border-[var(--line)] bg-white/40 p-4 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-medium text-[var(--ink)]">{jobTitle(j)}</p>
                        <span className="shrink-0 rounded-full border border-[var(--line)] px-3 py-0.5 font-mono text-[11px] uppercase">{JOB_STATUS[j.status] || j.status}</span>
                      </div>
                      <p className="mt-1 text-[var(--slate)]">{jobRoute(j)}</p>
                      {jobWhen(j) && <p className="font-mono text-[11px] text-[var(--slate)]">{jobWhen(j)}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {p.is_notary && (
              <section className="mt-8">
                <div className="flex items-end justify-between">
                  <h2 className="font-display text-xl font-semibold text-[var(--ink)]">Online notary portal</h2>
                  <Link to="/notary" className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Open notary dashboard</Link>
                </div>
                <p className="mt-1 text-sm text-[var(--slate)]">The dashboard opens with full admin access to the same data the notary sees.</p>
                <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                  {[['Upcoming', upcoming.length], ['Completed', completed.length], ['Earned', usdExact(completed.reduce((s, b) => s + (b.notary_fee_cents || 0), 0))]].map(([l, n]) => (
                    <div key={l} className="rounded-2xl border border-[var(--line)] bg-white/40 p-4"><p className="font-display text-3xl font-semibold text-[var(--ink)]">{n}</p><p className={lab}>{l}</p></div>
                  ))}
                </div>
                <div className="mt-4 space-y-2">
                  {bookings.length === 0 && <p className="text-sm text-[var(--slate)]">No bookings yet.</p>}
                  {bookings.slice(0, 15).map((b) => (
                    <div key={b.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--line)] bg-white/40 p-4 text-sm">
                      <div><p className="font-medium text-[var(--ink)]">{fmtWhen(b.slot_start)}</p><p className="text-[var(--slate)]">{b.contact_name} · {b.document_description}</p></div>
                      <span className="shrink-0 rounded-full border border-[var(--line)] px-3 py-0.5 font-mono text-[11px] uppercase">{STATUS_TEXT[b.status]}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </StaffShell>
  )
}
