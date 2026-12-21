import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import StaffShell from '../components/StaffShell'
import CourierRates from '../components/CourierRates'
import PlatformSettings from '../components/PlatformSettings'
import PromoCodes from '../components/PromoCodes'
import ReviewsManager from '../components/ReviewsManager'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { usd, fmt, fmtPickup, fmtDay, easternNow, addDays, routeUrl, PICKUP_WINDOWS } from '../lib/courier'

const STATUS_TEXT = {
  pending_payment: 'Awaiting payment',
  paid: 'Paid — needs a courier',
  assigned: 'Assigned',
  en_route: 'On the way',
  picked_up: 'Picked up',
  completed: 'Delivered',
  cancelled: 'Cancelled',
}

function RequestCard({ r, couriers, offers = [], onChanged, focusId }) {
  const [open, setOpen] = useState(r.status === 'paid' || r.id === focusId)
  const [courierId, setCourierId] = useState(r.courier_id || '')
  const [switching, setSwitching] = useState(false)
  const [scheduled, setScheduled] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [refund, setRefund] = useState(true)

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
        stops: r.stops || [],
        dropoff_contact_name: r.dropoff_contact_name,
        dropoff_contact_phone: r.dropoff_contact_phone,
        instructions: [r.rush ? 'RUSH' : null, r.notes].filter(Boolean).join(' — ') || null,
        scheduled_for: scheduled ? new Date(scheduled).toISOString() : null,
        status: 'offered',
        created_by: u?.user?.id,
      })
      .select('id')
      .single()
    if (e1) {
      setBusy(false)
      return setError(e1.message)
    }
    setBusy(false)
    supabase.functions.invoke('courier-offer', { body: { job_id: job.id, event: 'offered' } }).catch(() => {})
    setCourierId('')
    onChanged()
  }

  async function withdraw(job) {
    setBusy(true)
    setError('')
    const { error } = await supabase.from('courier_jobs').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', job.id)
    setBusy(false)
    if (error) return setError(error.message)
    onChanged()
  }

  // The customer paid this courier's own Stripe account, so a different courier means refund + re-pay.
  const needsSwitch = Boolean(r.stripe_account_id && courierId && courierId !== r.courier_id)

  async function switchCourier() {
    setBusy(true)
    setError('')
    const { data, error: e } = await supabase.functions.invoke('courier-reassign', { body: { request_id: r.id, courier_id: courierId } })
    let msg = data?.error
    if (!msg && e) {
      try { msg = (await e.context?.json())?.error } catch { /* ignore */ }
      msg = msg || e.message
    }
    setBusy(false)
    if (msg) return setError(msg)
    setSwitching(false)
    setCourierId('')
    onChanged()
  }

  const nameOf = (id) => { const c = couriers.find((x) => x.id === id); return c ? (c.full_name || c.email) : 'a courier' }
  const pending = offers.filter((o) => o.status === 'offered')
  const declined = offers.filter((o) => o.status === 'declined')

  async function cancel() {
    setBusy(true)
    setError('')
    const { data, error } = await supabase.functions.invoke('courier-cancel', {
      body: { request_id: r.id, reason: cancelReason, refund: r.status !== 'pending_payment' ? refund : false },
    })
    let msg = data?.error
    if (!msg && error) {
      try { msg = (await error.context?.json())?.error } catch { /* ignore */ }
      msg = msg || error.message
    }
    setBusy(false)
    if (msg) return setError(msg)
    setConfirming(false)
    onChanged()
  }

  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
  useEffect(() => {
    if (focusId && r.id === focusId) document.getElementById('req-' + r.id)?.scrollIntoView({ block: 'center' })
  }, [focusId, r.id])
  return (
    <div id={'req-' + r.id} className={`rounded-2xl border bg-white/40 p-5 ${r.id === focusId ? 'ring-2 ring-[var(--wax)] ' : ''}${r.status === 'paid' ? 'border-[var(--wax)]/50' : 'border-[var(--line)]'}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-start justify-between gap-3 text-left">
        <div>
          <p className="font-medium text-[var(--ink)]">{r.contact_name} · {usd(r.quote_cents)}{r.rush ? ' · RUSH' : ''}</p>
          <p className="text-sm text-[var(--slate)]">{r.pickup_address} → {(r.stops || []).map((x) => `${x.address} → `).join('')}{r.dropoff_address}{(r.stops || []).length > 0 && ` (${r.stops.length} extra stop${r.stops.length > 1 ? 's' : ''})`}</p>
          {r.pickup_date && <p className="text-sm font-medium text-[var(--ink)]">Pickup: {fmtPickup(r.pickup_date, r.pickup_window)}</p>}
          <p className="font-mono text-[11px] text-[var(--slate)]">{r.distance_miles} mi · booked {fmt(r.created_at)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">
          {STATUS_TEXT[r.status]}
        </span>
      </button>
      {open && (
        <div className="mt-4 space-y-3 border-t border-[var(--line)] pt-4 text-sm text-[var(--ink)]">
          <p><strong>Item:</strong> {r.item_description}</p>
          <p><strong>Order:</strong> {r.order_number}</p>
          <p><strong>Contact:</strong> {r.contact_email}{r.contact_phone ? ` · ${r.contact_phone}` : ''}</p>
          {r.notes && <p><strong>Notes:</strong> {r.notes}</p>}
          <p className="flex flex-wrap gap-x-5 gap-y-1">
            <a className="text-[var(--wax)] underline" href={`/track/${r.tracking_token}`} target="_blank" rel="noreferrer">Customer tracking page</a>
            <a className="text-[var(--wax)] underline" href={routeUrl(r.pickup_address, r.dropoff_address, (r.stops || []).map((x) => x.address))} target="_blank" rel="noreferrer">Open route in Maps</a>
          </p>
          {r.status === 'cancelled' && (
            <p className="text-[var(--slate)]">Cancelled{r.cancel_reason ? `: ${r.cancel_reason}` : ''}{r.refunded_at ? ' · refunded' : ''}</p>
          )}
          {r.status === 'paid' && pending.map((o) => (
            <p key={o.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--navy)]/30 bg-[var(--navy)]/5 p-3">
              <span>Offer sent to <strong>{nameOf(o.courier_id)}</strong> — waiting for a reply.</span>
              <button type="button" disabled={busy} onClick={() => withdraw(o)} className="text-xs text-[var(--wax)] underline">Withdraw offer</button>
            </p>
          ))}
          {r.status === 'paid' && declined.map((o) => (
            <p key={o.id} className="text-[var(--slate)]">
              <strong>{nameOf(o.courier_id)}</strong> declined{o.decline_reason ? `: “${o.decline_reason}”` : ''}.
            </p>
          ))}
          {r.courier_id && ['paid', 'pending_payment'].includes(r.status) && (
            <p className="rounded-lg border border-[var(--wax)]/30 bg-[var(--wax)]/5 p-3">
              Picked at checkout: <strong>{nameOf(r.courier_id)}</strong> — {r.status === 'paid' ? 'the customer paid their Stripe account directly' : 'the customer’s payment link goes to their Stripe account'}{r.application_fee_cents != null ? ` (your fee ${usd(r.application_fee_cents)})` : ''}.
              {r.status === 'paid' && pending.length === 0 && <> Approve to send them the offer, or choose someone else below.</>}
            </p>
          )}
          {r.status === 'paid' && pending.length === 0 && (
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
              <button type="button" disabled={!courierId || busy} onClick={needsSwitch ? () => setSwitching(true) : assign} className="rounded-full bg-[var(--wax)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
                {busy ? 'Working…' : needsSwitch ? 'Switch courier…' : courierId === r.courier_id && r.courier_id ? 'Approve & send offer' : declined.length ? 'Offer again' : 'Offer job'}
              </button>
            </div>
          )}
          {switching && needsSwitch && (
            <div className="space-y-2 rounded-lg border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-3">
              <p>Switching to <strong>{nameOf(courierId)}</strong> will <strong>refund {usd(r.quote_cents)}</strong> to the customer (and return your fee) and email them a new payment link for the new courier. The job is only confirmed once they pay again.</p>
              <div className="flex gap-3">
                <button type="button" disabled={busy} onClick={switchCourier} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">{busy ? 'Switching…' : 'Refund and switch'}</button>
                <button type="button" onClick={() => setSwitching(false)} className="text-xs underline">Keep {nameOf(r.courier_id)}</button>
              </div>
            </div>
          )}
          {r.status === 'pending_payment' && r.courier_id && couriers.length > 1 && (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Move this payment link to another courier</label>
                <select value={courierId} onChange={(e) => setCourierId(e.target.value)} className={input}>
                  <option value="">Choose…</option>
                  {couriers.filter((c) => c.id !== r.courier_id).map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
                </select>
              </div>
              <button type="button" disabled={!courierId || busy} onClick={switchCourier} className="rounded-full border border-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--wax)] disabled:opacity-50">Switch</button>
            </div>
          )}
          {['paid', 'pending_payment', 'assigned', 'en_route', 'picked_up'].includes(r.status) && !confirming && (
            <button type="button" onClick={() => setConfirming(true)} className="text-xs text-[var(--wax)] underline">
              {r.status === 'pending_payment' ? 'Cancel request' : 'Cancel and refund…'}
            </button>
          )}
          {confirming && (
            <div className="space-y-2 rounded-lg border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-3">
              <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Reason (optional, shown in your records)</label>
              <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} className={input} />
              {r.status !== 'pending_payment' && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} /> Refund {usd(r.quote_cents)} to the customer’s card via Stripe
                </label>
              )}
              <div className="flex gap-3">
                <button type="button" disabled={busy} onClick={cancel} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">
                  {busy ? 'Cancelling…' : 'Confirm cancel'}
                </button>
                <button type="button" onClick={() => setConfirming(false)} className="text-xs underline">Keep it</button>
              </div>
            </div>
          )}
          {error && <p className="text-[var(--wax)]">{error}</p>}
        </div>
      )}
    </div>
  )
}

export default function StaffCourierRequests() {
  const { isAdmin } = useAuth()
  const [qs] = useSearchParams()
  const focusId = qs.get('open') || undefined
  const [requests, setRequests] = useState([])
  const [couriers, setCouriers] = useState([])
  const [offers, setOffers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showUnpaid, setShowUnpaid] = useState(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('courier_requests').select('*').order('created_at', { ascending: false })
    if (error) setError(error.message)
    else setRequests(data || [])
    const ids = (data || []).filter((r) => r.status === 'paid').map((r) => r.id)
    if (ids.length) {
      const { data: o } = await supabase.from('courier_jobs').select('id,request_id,courier_id,status,decline_reason,created_at').in('request_id', ids).in('status', ['offered', 'declined']).order('created_at')
      setOffers(o || [])
    } else setOffers([])
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
    supabase.rpc('list_couriers').then(({ data }) => setCouriers(data || []))
  }, [load])

  const today = easternNow().date
  const winOrder = (w) => PICKUP_WINDOWS.findIndex((x) => x.value === w)
  const bySchedule = (a, b) =>
    (a.pickup_date || '9999').localeCompare(b.pickup_date || '9999') ||
    winOrder(a.pickup_window) - winOrder(b.pickup_window) ||
    new Date(a.created_at) - new Date(b.created_at)

  const needs = requests.filter((r) => r.status === 'paid').sort(bySchedule)
  const active = requests.filter((r) => ['assigned', 'en_route', 'picked_up'].includes(r.status)).sort(bySchedule)
  const done = requests.filter((r) => ['completed', 'cancelled'].includes(r.status))
  const unpaid = requests.filter((r) => r.status === 'pending_payment')
  const todayCount = [...needs, ...active].filter((r) => r.pickup_date === today).length
  const overdue = [...needs, ...active].filter((r) => r.pickup_date && r.pickup_date < today).length

  const dayLabel = (d) => (!d ? 'No date' : d === today ? `Today · ${fmtDay(d)}` : d === addDays(today, 1) ? `Tomorrow · ${fmtDay(d)}` : d < today ? `Overdue · ${fmtDay(d)}` : fmtDay(d))
  const groupByDay = (list) => {
    const groups = []
    list.forEach((r) => {
      const last = groups[groups.length - 1]
      if (last && last.date === r.pickup_date) last.items.push(r)
      else groups.push({ date: r.pickup_date, items: [r] })
    })
    return groups
  }
  const renderBoard = (list) =>
    groupByDay(list).map((g) => (
      <div key={g.date || 'none'} className="space-y-3">
        <p className={`font-mono text-[11px] uppercase tracking-widest ${g.date && g.date < today ? 'text-[var(--wax)]' : 'text-[var(--slate)]'}`}>{dayLabel(g.date)}</p>
        {g.items.map((r) => <RequestCard key={r.id} focusId={focusId} r={r} couriers={couriers} offers={offers.filter((o) => o.request_id === r.id)} onChanged={load} />)}
      </div>
    ))

  return (
    <StaffShell>
      <section className="border-b border-[var(--line)] px-6 py-10">
        <div className="mx-auto max-w-4xl">
          <Link to="/staff" className="font-mono text-xs uppercase tracking-widest text-[var(--slate)] hover:text-[var(--wax)]">← Staff dashboard</Link>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">Courier requests</h1>
          <p className="mt-1 text-sm text-[var(--slate)]">Stand-alone courier jobs booked from the public Courier page. Customers pay the courier they are matched with directly. Paid requests wait here for you to approve the pick or choose another courier. <Link to="/staff/team" className="text-[var(--wax)] underline">Add or remove couriers</Link>.</p>
        </div>
      </section>
      <section className="mx-auto max-w-4xl space-y-4 px-6 py-8">
        <CourierRates />
        {isAdmin && <PlatformSettings />}
        {isAdmin && <PromoCodes />}
        {isAdmin && <ReviewsManager />}
        {loading && <p className="font-mono text-sm text-[var(--slate)]">Loading…</p>}
        {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
        {couriers.length === 0 && !loading && (
          <p className="rounded-lg bg-[var(--wax)]/10 p-3 text-sm text-[var(--ink)]">No couriers yet — add one on the <Link to="/staff/team" className="underline">Team page</Link>.</p>
        )}

        <div className="grid grid-cols-3 gap-3 pt-2 text-center">
          {[['Needs a courier', needs.length, needs.length > 0], ['Scheduled today', todayCount, false], ['Overdue', overdue, overdue > 0]].map(([label, n, hot]) => (
            <div key={label} className={`rounded-2xl border p-4 ${hot ? 'border-[var(--wax)]/60 bg-[var(--wax)]/5' : 'border-[var(--line)] bg-white/40'}`}>
              <p className="font-display text-3xl font-semibold text-[var(--ink)]">{n}</p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{label}</p>
            </div>
          ))}
        </div>

        <p className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Needs a courier ({needs.length})</p>
        {needs.length === 0 && <p className="text-sm text-[var(--slate)]">Nothing waiting.</p>}
        {renderBoard(needs)}

        {active.length > 0 && <p className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">In progress ({active.length})</p>}
        {renderBoard(active)}

        {done.length > 0 && <p className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Completed / cancelled</p>}
        {done.map((r) => <RequestCard key={r.id} focusId={focusId} r={r} couriers={couriers} onChanged={load} />)}

        {unpaid.length > 0 && (
          <>
            <button type="button" onClick={() => setShowUnpaid((s) => !s)} className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)] underline">
              {showUnpaid ? 'Hide' : 'Show'} unpaid quotes ({unpaid.length})
            </button>
            {showUnpaid && unpaid.map((r) => <RequestCard key={r.id} focusId={focusId} r={r} couriers={couriers} onChanged={load} />)}
          </>
        )}
      </section>
    </StaffShell>
  )
}
