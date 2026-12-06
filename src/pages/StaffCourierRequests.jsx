import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import CourierRates from '../components/CourierRates'
import { supabase } from '../lib/supabaseClient'
import { JOB_TYPES, usd, fmt } from '../lib/courier'

const STATUS_TEXT = {
  pending_payment: 'Awaiting payment',
  paid: 'Paid — needs a courier',
  assigned: 'Assigned',
  en_route: 'On the way',
  picked_up: 'Picked up',
  completed: 'Delivered',
  cancelled: 'Cancelled',
}

function RequestCard({ r, couriers, onChanged }) {
  const [open, setOpen] = useState(r.status === 'paid')
  const [courierId, setCourierId] = useState('')
  const [scheduled, setScheduled] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function assign() {
    setBusy(true)
    setError('')
    const { data: u } = await supabase.auth.getUser()
    const { data: job, error: e1 } = await supabase
      .from('courier_jobs')
      .insert({
        request_id: r.id,
        courier_id: courierId,
        job_type: 'courier_run',
        location_name: r.contact_name,
        address: r.pickup_address,
        contact_name: r.contact_name,
        contact_phone: r.contact_phone,
        dropoff_address: r.dropoff_address,
        dropoff_contact_name: r.dropoff_contact_name,
        dropoff_contact_phone: r.dropoff_contact_phone,
        instructions: [r.rush ? 'RUSH' : null, r.notes].filter(Boolean).join(' — ') || null,
        scheduled_for: scheduled ? new Date(scheduled).toISOString() : null,
        created_by: u?.user?.id,
      })
      .select('id')
      .single()
    if (e1) {
      setBusy(false)
      return setError(e1.message)
    }
    const { error: e2 } = await supabase
      .from('courier_requests')
      .update({ status: 'assigned', updated_at: new Date().toISOString() })
      .eq('id', r.id)
    setBusy(false)
    if (e2) return setError(e2.message)
    supabase.functions.invoke('courier-notify', { body: { job_id: job.id } }).catch(() => {})
    onChanged()
  }

  async function cancel() {
    const { error } = await supabase
      .from('courier_requests')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', r.id)
    if (error) setError(error.message)
    else onChanged()
  }

  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
  return (
    <div className={`rounded-2xl border bg-white/40 p-5 ${r.status === 'paid' ? 'border-[var(--wax)]/50' : 'border-[var(--line)]'}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-start justify-between gap-3 text-left">
        <div>
          <p className="font-medium text-[var(--ink)]">{r.contact_name} · {usd(r.quote_cents)}{r.rush ? ' · RUSH' : ''}</p>
          <p className="text-sm text-[var(--slate)]">{r.pickup_address} → {r.dropoff_address}</p>
          <p className="font-mono text-[11px] text-[var(--slate)]">{r.distance_miles} mi · {fmt(r.created_at)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--ink)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">
          {STATUS_TEXT[r.status]}
        </span>
      </button>
      {open && (
        <div className="mt-4 space-y-3 border-t border-[var(--line)] pt-4 text-sm text-[var(--ink)]">
          <p><strong>Item:</strong> {r.item_description}</p>
          <p><strong>Contact:</strong> {r.contact_email}{r.contact_phone ? ` · ${r.contact_phone}` : ''}</p>
          {r.notes && <p><strong>Notes:</strong> {r.notes}</p>}
          <p><a className="text-[var(--wax)] underline" href={`/track/${r.tracking_token}`} target="_blank" rel="noreferrer">Open customer tracking page</a></p>
          {r.status === 'paid' && (
            <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Courier</label>
                <select value={courierId} onChange={(e) => setCourierId(e.target.value)} className={input}>
                  <option value="">Choose…</option>
                  {couriers.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
                </select>
              </div>
              <div>
                <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Needed by (optional)</label>
                <input type="datetime-local" value={scheduled} onChange={(e) => setScheduled(e.target.value)} className={input} />
              </div>
              <button type="button" disabled={!courierId || busy} onClick={assign} className="rounded-full bg-[var(--wax)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
                {busy ? 'Assigning…' : 'Assign'}
              </button>
            </div>
          )}
          {['paid', 'pending_payment'].includes(r.status) && (
            <button type="button" onClick={cancel} className="text-xs text-[var(--wax)] underline">Cancel request (refund in Stripe if paid)</button>
          )}
          {error && <p className="text-[var(--wax)]">{error}</p>}
        </div>
      )}
    </div>
  )
}

export default function StaffCourierRequests() {
  const [requests, setRequests] = useState([])
  const [couriers, setCouriers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showUnpaid, setShowUnpaid] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('courier_requests').select('*').order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setRequests(data || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    supabase.rpc('list_couriers').then(({ data }) => setCouriers(data || []))
  }, [load])

  const needs = requests.filter((r) => r.status === 'paid')
  const active = requests.filter((r) => ['assigned', 'en_route', 'picked_up'].includes(r.status))
  const done = requests.filter((r) => ['completed', 'cancelled'].includes(r.status))
  const unpaid = requests.filter((r) => r.status === 'pending_payment')

  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-10">
        <div className="mx-auto max-w-4xl">
          <Link to="/staff" className="font-mono text-xs uppercase tracking-widest text-[var(--slate)] hover:text-[var(--wax)]">← Staff dashboard</Link>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">Courier requests</h1>
          <p className="mt-1 text-sm text-[var(--slate)]">Stand-alone courier jobs booked from the public Courier page. Paid requests wait here for you to assign a courier. <Link to="/staff/team" className="text-[var(--wax)] underline">Add or remove couriers</Link>.</p>
        </div>
      </section>
      <section className="mx-auto max-w-4xl space-y-4 px-6 py-8">
        <CourierRates />
        {loading && <p className="font-mono text-sm text-[var(--slate)]">Loading…</p>}
        {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
        {couriers.length === 0 && !loading && (
          <p className="rounded-lg bg-[var(--wax)]/10 p-3 text-sm text-[var(--ink)]">No couriers yet — add one on the <Link to="/staff/team" className="underline">Team page</Link>.</p>
        )}

        <p className="pt-2 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Needs a courier ({needs.length})</p>
        {needs.length === 0 && <p className="text-sm text-[var(--slate)]">Nothing waiting.</p>}
        {needs.map((r) => <RequestCard key={r.id} r={r} couriers={couriers} onChanged={load} />)}

        {active.length > 0 && <p className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">In progress ({active.length})</p>}
        {active.map((r) => <RequestCard key={r.id} r={r} couriers={couriers} onChanged={load} />)}

        {done.length > 0 && <p className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Completed / cancelled</p>}
        {done.map((r) => <RequestCard key={r.id} r={r} couriers={couriers} onChanged={load} />)}

        {unpaid.length > 0 && (
          <>
            <button type="button" onClick={() => setShowUnpaid((s) => !s)} className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)] underline">
              {showUnpaid ? 'Hide' : 'Show'} unpaid quotes ({unpaid.length})
            </button>
            {showUnpaid && unpaid.map((r) => <RequestCard key={r.id} r={r} couriers={couriers} onChanged={load} />)}
          </>
        )}
      </section>
    </Layout>
  )
}
