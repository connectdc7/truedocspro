import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'
import TipPicker from '../components/TipPicker'
import { usd, fmt, fmtPickup } from '../lib/courier'

const STEPS = [
  { key: 'paid', label: 'Booked' },
  { key: 'assigned', label: 'Courier assigned' },
  { key: 'en_route', label: 'On the way' },
  { key: 'picked_up', label: 'Picked up' },
  { key: 'completed', label: 'Delivered' },
]
const ORDER = ['pending_payment', 'paid', 'assigned', 'en_route', 'picked_up', 'completed']
const EVENT_LABELS = { en_route: 'Courier on the way to pickup', picked_up: 'Package picked up', completed: 'Delivered', note: 'Update from courier' }

export default function CourierTrack() {
  useDocumentHead({ title: 'Track your courier', description: 'Track your True Doc Pros courier delivery.', path: '/track', noindex: true })
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const justPaid = new URLSearchParams(window.location.search).get('paid')
  const [tipAmt, setTipAmt] = useState(500)
  const [tipBusy, setTipBusy] = useState(false)
  const [tipError, setTipError] = useState('')

  const load = useCallback(async (body = {}) => {
    const { data: d, error: e } = await supabase.functions.invoke('courier-track', { body: { token, ...body } })
    if (e || d?.error) {
      let msg = d?.error
      if (!msg && e) { try { msg = (await e.context?.json())?.error } catch { /* ignore */ } }
      setError(msg || 'We couldn’t find that tracking link.')
      return
    }
    setError('')
    setData(d)
  }, [token])

  useEffect(() => {
    // Back from Stripe after a tip: verify it with Stripe, then refresh
    const qs = new URLSearchParams(window.location.search)
    if (qs.get('tip') && qs.get('cs')) {
      supabase.functions.invoke('courier-tip', { body: { action: 'confirm', token, session_id: qs.get('cs') } })
        .finally(() => { window.history.replaceState({}, '', window.location.pathname); load() })
    }
  }, [token, load])

  async function sendTip() {
    setTipBusy(true); setTipError('')
    const { data: d, error: e } = await supabase.functions.invoke('courier-tip', { body: { action: 'create', token, amount_cents: tipAmt } })
    let msg = d?.error
    if (!msg && e) { try { msg = (await e.context?.json())?.error } catch { /* ignore */ } msg = msg || e.message }
    if (msg || !d?.url) { setTipBusy(false); return setTipError(msg || 'Something went wrong. Please try again.') }
    window.location.href = d.url
  }

  useEffect(() => {
    load()
    const t = setInterval(() => load(), 20000)
    return () => clearInterval(t)
  }, [load])

  if (error) {
    return (
      <Layout>
        <section className="mx-auto max-w-xl px-6 py-24 text-center">
          <p className="text-[var(--ink)]">{error}</p>
          <Link to="/courier-service" className="mt-4 inline-block text-[var(--wax)] underline">Request a courier</Link>
        </section>
      </Layout>
    )
  }
  if (!data) return <Layout><div className="flex min-h-[50vh] items-center justify-center font-mono text-sm text-[var(--slate)]">Loading…</div></Layout>

  const r = data.request
  const idx = ORDER.indexOf(r.status)
  const timeline = [
    { t: r.created_at, text: 'Request received' },
    r.paid_at && { t: r.paid_at, text: 'Payment received' },
    r.assigned_at && { t: r.assigned_at, text: 'Courier assigned' },
    r.cancelled_at && { t: r.cancelled_at, text: r.refunded ? 'Cancelled and refunded' : 'Cancelled' },
    ...data.events.map((e) => ({
      t: e.created_at,
      text: `${EVENT_LABELS[e.event] || e.event}${e.recipient_name ? ` — received by ${e.recipient_name}` : ''}`,
      note: e.note,
    })),
  ].filter(Boolean).sort((a, b) => new Date(a.t) - new Date(b.t))

  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-10">
        <div className="mx-auto max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Courier tracking · {r.order_number}</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">
            {r.status === 'cancelled' ? 'Request cancelled' : r.status === 'completed' ? 'Delivered' : r.status === 'pending_payment' ? 'Awaiting payment' : `Hi ${r.first_name}, here’s your delivery`}
          </h1>
          <p className="mt-1 text-sm text-[var(--slate)]">{r.item_description}</p>
          {justPaid && r.status === 'pending_payment' && (
            <p className="mt-3 rounded-lg bg-[var(--brass)]/10 p-3 text-sm text-[var(--ink)]">Confirming your payment… this page updates automatically.</p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-2xl space-y-6 px-6 py-8">
        {r.status === 'cancelled' && (
          <div className="rounded-2xl border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-6 text-sm text-[var(--ink)]">
            This request was cancelled{r.cancelled_at ? ` on ${fmt(r.cancelled_at)}` : ''}.{' '}
            {r.refunded ? `${usd(r.quote_cents)} was refunded to your card (allow 5–10 business days).` : 'You were not charged.'}{' '}
            <Link to="/courier-service" className="text-[var(--wax)] underline">Book a new courier</Link>
          </div>
        )}
        {r.status !== 'pending_payment' && r.status !== 'cancelled' && (
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
            <div className="relative flex justify-between">
              <div className="absolute left-0 right-0 top-[9px] h-[2px] bg-[var(--line)]" />
              <div className="absolute left-0 top-[9px] h-[2px] bg-[var(--wax)] transition-all" style={{ width: `${(Math.max(idx - 1, 0) / (STEPS.length - 1)) * 100}%` }} />
              {STEPS.map((s) => {
                const done = ORDER.indexOf(s.key) <= idx
                return (
                  <div key={s.key} className="relative z-10 flex flex-col items-center gap-2" style={{ width: `${100 / STEPS.length}%` }}>
                    <div className={`h-5 w-5 rounded-full border-2 ${done ? 'border-[var(--wax)] bg-[var(--wax)]' : 'border-[var(--line)] bg-[var(--parchment)]'}`} />
                    <span className={`text-center font-mono text-[10px] uppercase tracking-wide ${done ? 'text-[var(--ink)]' : 'text-[var(--slate)]'}`}>{s.label}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="grid gap-4 rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)] sm:grid-cols-2">
          {r.pickup_date && (
            <div className="sm:col-span-2"><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Scheduled pickup</p><p className="font-medium">{fmtPickup(r.pickup_date, r.pickup_window)}</p></div>
          )}
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Pickup</p><p>{r.pickup_address}</p></div>
          {(r.stops || []).map((x, i) => (
            <div key={i}><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Stop {i + 1}</p><p>{x.address}</p></div>
          ))}
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{(r.stops || []).length > 0 ? 'Final drop-off' : 'Drop-off'}</p><p>{r.dropoff_address}</p></div>
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Distance</p><p>{r.distance_miles} mi{r.rush ? ' · Rush' : ''}</p></div>
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Price</p><p>{usd(r.quote_cents)}{(r.tip_cents + r.late_tip_cents) > 0 ? ` + ${usd(r.tip_cents + r.late_tip_cents)} tip` : ''}{r.status === 'pending_payment' ? ' (unpaid)' : r.status === 'cancelled' ? (r.refunded ? ' (refunded)' : '') : ' (paid)'}</p></div>
        </div>

        {r.status === 'completed' && r.can_tip && (
          <div className="rounded-2xl border border-[var(--wax)]/40 bg-white/60 p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Delivered. Say thanks?</p>
            <p className="mb-3 mt-1 text-sm text-[var(--slate)]">Leave your courier a tip. 100% goes to them.</p>
            <TipPicker value={tipAmt} onChange={setTipAmt} min={300} />
            {tipError && <p className="mt-2 text-sm text-[var(--wax)]">{tipError}</p>}
            <button type="button" onClick={sendTip} disabled={tipBusy || tipAmt < 100} className="mt-4 rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
              {tipBusy ? 'Redirecting to payment…' : `Tip ${usd(tipAmt)}`}
            </button>
          </div>
        )}
        {r.status === 'completed' && !r.can_tip && r.late_tip_cents > 0 && (
          <p className="rounded-2xl border border-[var(--line)] bg-white/40 p-4 text-sm text-[var(--ink)]">Thank you! Your {usd(r.late_tip_cents)} tip went to your courier.</p>
        )}

        <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Timeline</p>
          <ol className="mt-3 space-y-3 border-l-2 border-[var(--wax)]/40 pl-4">
            {timeline.map((e, i) => (
              <li key={i} className="text-sm text-[var(--ink)]">
                <span className="font-mono text-xs text-[var(--slate)]">{fmt(e.t)}</span> — <strong>{e.text}</strong>
                {e.note && <p className="text-[var(--slate)]">{e.note}</p>}
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)]">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Notifications</p>
          <label className="mt-3 flex items-center gap-2">
            <input type="checkbox" checked={r.notify_email} onChange={(e) => load({ notify_email: e.target.checked })} /> Email me when the status changes
          </label>
          <label className="mt-2 flex items-center gap-2 text-[var(--slate)]">
            <input type="checkbox" disabled /> Text message updates <span className="font-mono text-[10px] uppercase">coming soon</span>
          </label>
        </div>
        <p className="text-center text-xs text-[var(--slate)]">Bookmark this page — it’s your private tracking link. Questions? <Link to="/contact" className="text-[var(--wax)] underline">Contact us</Link>.</p>
      </section>
    </Layout>
  )
}
