import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import { SERVICE_STEPS, STEP_LABELS } from './ProcessingQueue'

// Staff-only panels for a single order: header, payment, delivery address and tracking, internal notes and activity.

const SERVICE_LABEL = { notary: 'Notary', apostille: 'Apostille', embassy: 'Embassy legalization' }
const STATUS_LABEL = { received: 'Received', in_process: 'In process', ready: 'Ready', shipped: 'Shipped / Returned' }
// Base service fee before the batch pricing existed (orders paid before it have no stored fee) and today's first-document fee
const LEGACY_PRICE = { notary: 3000, apostille: 8500, embassy: 15000 }
const PRICE = { notary: 3000, apostille: 17500, embassy: 15000 }
const EXPEDITE = { notary: 1500, apostille: 4000, embassy: 7500 }
const COPY_FEE = 1500
const usd = (c) => `$${((c || 0) / 100).toFixed(2)}`
const card = 'mt-6 rounded-2xl border border-[var(--line)] bg-white/40 p-6'
const label = 'font-mono text-xs uppercase tracking-widest text-[var(--slate)]'
const field = 'w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm outline-none focus:border-[var(--wax)]'
const btnDark = 'rounded-full bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--parchment)] transition-colors hover:bg-[var(--wax)] disabled:opacity-50'
const btnLine = 'rounded-full border border-[var(--ink)]/25 px-4 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--wax)] hover:text-[var(--wax)] disabled:opacity-50'

// What this order should cost before any promo (same prices the checkout uses)
// The base service fee of one order: the amount stored at checkout, else the price in force when it was paid
export function orderBaseCents(o) {
  if (o.service_fee_cents != null) return o.service_fee_cents
  return (o.payment_status === 'paid' ? LEGACY_PRICE : PRICE)[o.service] || 0
}

export function orderTotalCents(o) {
  const service = orderBaseCents(o) + (o.is_expedited ? EXPEDITE[o.service] || 0 : 0) + (o.notary_copy ? COPY_FEE : 0)
  return service + (o.embassy_fee_cents || 0) + (o.sos_fee_cents || 0)
}

async function readError(error, fallback) {
  try { const j = await error?.context?.json(); if (j?.error) return j.error } catch { /* ignore */ }
  return error?.message || fallback
}

const TRACK_URL = {
  USPS: (n) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(n)}`,
  UPS: (n) => `https://www.ups.com/track?tracknum=${encodeURIComponent(n)}`,
  FedEx: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`,
  DHL: (n) => `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${encodeURIComponent(n)}`,
}

export function OrderHeaderBar({ order, clientEmail }) {
  const [copied, setCopied] = useState(false)
  const trackUrl = order.track_token ? `${window.location.origin}/order-status/${order.track_token}` : ''
  const paid = order.payment_status === 'paid'
  async function copy() {
    try { await navigator.clipboard.writeText(trackUrl); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { /* ignore */ }
  }
  return (
    <div className="mt-4 rounded-2xl border border-[var(--line)] bg-white/50 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-lg font-semibold tracking-wide text-[var(--ink)]">{order.order_number}</span>
        <span className="rounded-full bg-[var(--navy)]/10 px-3 py-1 font-mono text-[11px] uppercase text-[var(--navy)]">{STATUS_LABEL[order.status] || order.status}</span>
        <span className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase ${paid ? 'bg-[var(--complete)]/15 text-[var(--complete)]' : 'bg-[var(--wax)]/15 text-[var(--wax)]'}`}>{paid ? 'Paid' : 'Unpaid'}</span>
        {order.completed && <span className="rounded-full bg-[var(--complete)]/15 px-3 py-1 font-mono text-[11px] uppercase text-[var(--complete)]">Completed</span>}
        {order.is_expedited && <span className="rounded-full bg-[var(--brass)]/20 px-3 py-1 font-mono text-[11px] uppercase text-[var(--brass)]">Expedited</span>}
      </div>
      <p className="mt-2 text-sm text-[var(--slate)]">
        {SERVICE_LABEL[order.service]}{order.destination_country ? ` · ${order.destination_country}` : ''} · Submitted {new Date(order.created_at).toLocaleDateString()}
        {order.needed_by_date ? ` · Needed by ${new Date(order.needed_by_date + 'T12:00:00').toLocaleDateString()}` : ''}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {clientEmail && <a href={`mailto:${clientEmail}?subject=${encodeURIComponent(`Your order ${order.order_number}`)}`} className={btnLine}>Email client</a>}
        {order.contact_phone && <a href={`tel:${order.contact_phone}`} className={btnLine}>Call {order.contact_phone}</a>}
        {trackUrl && <button type="button" onClick={copy} className={btnLine}>{copied ? 'Copied' : 'Copy client tracking link'}</button>}
        {trackUrl && <a href={trackUrl} target="_blank" rel="noreferrer" className={btnLine}>See what the client sees</a>}
        <a href="#update-status" className={btnLine}>Update status ↓</a>
      </div>
    </div>
  )
}

export function PaymentCard({ order, clientEmail, isAdmin, onChanged }) {
  const { user, profile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const [msg, setMsg] = useState('')
  const [showRecord, setShowRecord] = useState(false)
  const [method, setMethod] = useState('cash')
  const [amount, setAmount] = useState('')
  const [payNote, setPayNote] = useState('')
  const [showRefund, setShowRefund] = useState(false)
  const [refundAmt, setRefundAmt] = useState('')
  const [refundWhy, setRefundWhy] = useState('')
  const [refundEmail, setRefundEmail] = useState(true)

  const paid = order.payment_status === 'paid'
  const expected = orderTotalCents(order)

  async function createLink() {
    setBusy(true); setError(''); setMsg('')
    const { data, error: e } = await supabase.functions.invoke('create-checkout-session', { body: { order_id: order.id, staff_link: true } })
    setBusy(false)
    if (e || !data?.url) return setError(await readError(e, 'Could not create the payment link.'))
    setLink(data.url)
    onChanged({}, true)
  }

  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setMsg('Link copied.') } catch { setMsg('Select the link and copy it.') }
  }

  async function emailLink() {
    setBusy(true); setError(''); setMsg('')
    const { error: e } = await supabase.functions.invoke('notify-client', {
      body: {
        order_id: order.id,
        subject: `Payment link for your order ${order.order_number}`,
        message: `Hi ${order.contact_name || 'there'},\n\nHere is your secure payment link for "${order.document_name}" (order ${order.order_number}):\n\n<a href="${link}">Pay securely online</a>\n\nThe link works for 24 hours. If it expires, reply to this email and we will send a new one.`,
      },
    })
    setBusy(false)
    if (e) return setError('The email could not be sent. You can copy the link and send it yourself.')
    setMsg(`Link emailed to ${clientEmail}.`)
  }

  async function recordPayment(e) {
    e.preventDefault()
    setError('')
    const dollars = Number(amount || (expected / 100))
    if (!(dollars > 0)) return setError('Enter the amount received.')
    setBusy(true)
    const cents = Math.round(dollars * 100)
    const { error: err } = await supabase.from('orders').update({
      payment_status: 'paid', amount_cents: cents, payment_method: method, paid_at: new Date().toISOString(),
    }).eq('id', order.id)
    if (!err) {
      await supabase.from('order_notes').insert({
        order_id: order.id, kind: 'note', author_id: user?.id, author_name: profile?.full_name || profile?.email || user?.email || 'Staff',
        body: `Recorded ${method.replace('_', ' ')} payment of ${usd(cents)}${payNote.trim() ? ` — ${payNote.trim()}` : ''}`,
      })
    }
    setBusy(false)
    if (err) return setError(err.message)
    setShowRecord(false); setAmount(''); setPayNote('')
    onChanged({ payment_status: 'paid', amount_cents: cents, payment_method: method, paid_at: new Date().toISOString() }, true)
  }

  async function markUnpaid() {
    if (!window.confirm('Mark this order as unpaid? Only do this to fix a mistake.')) return
    setBusy(true); setError('')
    const { error: err } = await supabase.from('orders').update({ payment_status: 'unpaid', payment_method: null, paid_at: null }).eq('id', order.id)
    setBusy(false)
    if (err) return setError(err.message)
    onChanged({ payment_status: 'unpaid', payment_method: null, paid_at: null }, true)
  }

  async function refund(e) {
    e.preventDefault()
    setError(''); setMsg('')
    const left = (order.amount_cents || 0) - (order.refunded_cents || 0)
    const dollars = refundAmt === '' ? left / 100 : Number(refundAmt)
    if (!(dollars > 0)) return setError('Enter the amount to refund.')
    const cents = Math.round(dollars * 100)
    if (cents > left) return setError(`The most you can still refund is ${usd(left)}.`)
    const onlineCard = !order.payment_method && order.stripe_checkout_session_id
    const ok = window.confirm(onlineCard
      ? `Refund ${usd(cents)} to the client's card? This sends real money back through Stripe and cannot be undone.`
      : `Record a ${usd(cents)} refund? Nothing is sent automatically. You must return the money yourself (${order.payment_method ? order.payment_method.replace('_', ' ') : 'how it was paid'}).`)
    if (!ok) return
    setBusy(true)
    const { data, error: fnErr } = await supabase.functions.invoke('refund-order', {
      body: { order_id: order.id, amount_cents: cents, reason: refundWhy, email_client: refundEmail },
    })
    let problem = data?.error
    if (fnErr && !problem) { try { problem = (await fnErr.context.json())?.error } catch { problem = fnErr.message } }
    setBusy(false)
    if (problem) return setError(problem)
    setShowRefund(false); setRefundAmt(''); setRefundWhy('')
    setMsg(`Refunded ${usd(cents)}${data?.emailed ? ' and the client was emailed' : ''}.`)
    onChanged({ refunded_cents: data.refunded_cents, refunded_at: new Date().toISOString() }, true)
  }

  const how = order.payment_method ? order.payment_method.replace('_', ' ') : order.stripe_checkout_session_id ? 'card online (Stripe)' : ''

  return (
    <div id="payment" className={`${card} scroll-mt-24`}>
      <p className={label}>Payment</p>
      {paid ? (
        <div className="mt-3">
          <p className="text-lg font-medium text-[var(--complete)]">Paid {usd(order.amount_cents)}</p>
          <p className="text-sm text-[var(--slate)]">
            {how ? `Received by ${how}` : 'Received'}{order.paid_at ? ` on ${new Date(order.paid_at).toLocaleDateString()}` : ''}
            {order.promo_code ? ` · Promo ${order.promo_code} (−${usd(order.discount_cents)})` : ''}
          </p>
          {order.refunded_cents > 0 && (
            <p className="mt-2 rounded-lg bg-[var(--wax)]/10 px-3 py-2 text-sm text-[var(--wax)]">
              Refunded {usd(order.refunded_cents)}{order.refunded_cents >= order.amount_cents ? ' (in full)' : ` of ${usd(order.amount_cents)}`}
            </p>
          )}
          {msg && <p className="mt-2 text-sm text-[var(--complete)]">{msg}</p>}
          {error && <p className="mt-2 text-sm text-[var(--wax)]">{error}</p>}
          {isAdmin && order.amount_cents - (order.refunded_cents || 0) > 0 && (
            <button type="button" onClick={() => setShowRefund(!showRefund)} className={`${btnLine} mt-3`}>Refund…</button>
          )}
          {showRefund && (
            <form onSubmit={refund} className="mt-3 grid gap-3 rounded-lg border border-[var(--line)] bg-white/50 p-4 sm:grid-cols-2">
              <div>
                <label htmlFor="refund-amt" className={label}>Amount ($)</label>
                <input id="refund-amt" value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} inputMode="decimal" placeholder={((order.amount_cents - (order.refunded_cents || 0)) / 100).toFixed(2)} className={`${field} mt-1`} />
                <p className="mt-1 text-xs text-[var(--slate)]">Leave blank to refund everything left.</p>
              </div>
              <div>
                <label htmlFor="refund-why" className={label}>Reason</label>
                <input id="refund-why" value={refundWhy} onChange={(e) => setRefundWhy(e.target.value)} placeholder="Document could not be certified" className={`${field} mt-1`} />
              </div>
              <label className="flex items-center gap-2 text-sm text-[var(--ink)] sm:col-span-2">
                <input type="checkbox" checked={refundEmail} onChange={(e) => setRefundEmail(e.target.checked)} /> Email the client about this refund
              </label>
              <div className="sm:col-span-2">
                <button type="submit" disabled={busy} className={btnDark}>{busy ? 'Working…' : 'Issue refund'}</button>
                <p className="mt-2 text-xs text-[var(--slate)]">Card payments are refunded through Stripe to the original card. Cash, check and Zelle payments are only recorded here; you return that money yourself.</p>
              </div>
            </form>
          )}
          {isAdmin && !(order.refunded_cents > 0) && <button type="button" onClick={markUnpaid} disabled={busy} className="mt-3 block text-xs text-[var(--wax)] underline">Mark as unpaid (fix a mistake)</button>}
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-lg font-medium text-[var(--wax)]">Unpaid · about {usd(expected)}</p>
          <p className="text-sm text-[var(--slate)]">
            Service plus embassy and Secretary of State fees{order.promo_code ? `, with promo ${order.promo_code} applied when the link is made` : ''}. The exact amount is fixed when you create the link.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={createLink} disabled={busy} className={btnDark}>{link ? 'Create a new link' : 'Create payment link'}</button>
            <button type="button" onClick={() => setShowRecord(!showRecord)} className={btnLine}>Record a payment received</button>
          </div>

          {link && (
            <div className="mt-4 space-y-2">
              <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Payment link" className={`${field} font-mono text-xs`} />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={copyLink} className={btnLine}>Copy link</button>
                <button type="button" onClick={emailLink} disabled={busy || !clientEmail} className={btnLine}>Email it to {clientEmail || 'client'}</button>
              </div>
              <p className="text-xs text-[var(--slate)]">The link works for 24 hours and opens the secure Stripe payment page. The order is marked paid automatically when the client pays.</p>
            </div>
          )}

          {showRecord && (
            <form onSubmit={recordPayment} className="mt-4 grid gap-3 rounded-lg border border-[var(--line)] bg-white/50 p-4 sm:grid-cols-2">
              <div>
                <label htmlFor="pay-method" className={label}>How was it paid?</label>
                <select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value)} className={`${field} mt-1`}>
                  <option value="cash">Cash</option>
                  <option value="check">Check</option>
                  <option value="zelle_bank">Zelle or bank transfer</option>
                  <option value="card_in_person">Card in person</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="pay-amount" className={label}>Amount received ($)</label>
                <input id="pay-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={(expected / 100).toFixed(2)} className={`${field} mt-1`} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="pay-note" className={label}>Note (optional)</label>
                <input id="pay-note" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Check number, who paid, etc." className={`${field} mt-1`} />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" disabled={busy} className={btnDark}>Mark as paid</button>
                <p className="mt-2 text-xs text-[var(--slate)]">Use this only when you actually received the money outside the website. It is recorded in the activity log with your name.</p>
              </div>
            </form>
          )}
        </div>
      )}
      {error && <p className="mt-3 text-sm text-[var(--wax)]">{error}</p>}
      {msg && <p className="mt-3 text-sm text-[var(--complete)]">{msg}</p>}
    </div>
  )
}

const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Our courier', 'Hand delivered', 'Other']

export function DeliveryCard({ order, clientEmail, onChanged }) {
  const [f, setF] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    setF({
      ship_name: order.ship_name || order.contact_name || '',
      ship_line1: order.ship_line1 || '', ship_line2: order.ship_line2 || '',
      ship_city: order.ship_city || '', ship_state: order.ship_state || '', ship_zip: order.ship_zip || '',
      ship_country: order.ship_country || 'United States',
      return_carrier: order.return_carrier || '', return_tracking: order.return_tracking || '',
    })
  }, [order.id, order.ship_name, order.ship_line1, order.ship_line2, order.ship_city, order.ship_state, order.ship_zip, order.ship_country, order.return_carrier, order.return_tracking, order.contact_name])

  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }))
  const hasAddress = Boolean(order.ship_line1)

  async function save(e) {
    e?.preventDefault()
    setBusy(true); setError(''); setMsg('')
    const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v).trim() || null]))
    const { error: err } = await supabase.from('orders').update(clean).eq('id', order.id)
    setBusy(false)
    if (err) return setError(err.message)
    setMsg('Saved.')
    onChanged(clean, true)
  }

  async function copyAddress() {
    const text = [f.ship_name, f.ship_line1, f.ship_line2, [f.ship_city, f.ship_state, f.ship_zip].filter(Boolean).join(' '), f.ship_country].filter(Boolean).join('\n')
    try { await navigator.clipboard.writeText(text); setMsg('Address copied.') } catch { /* ignore */ }
  }

  async function emailTracking() {
    setBusy(true); setError(''); setMsg('')
    const url = TRACK_URL[f.return_carrier]?.(f.return_tracking)
    const { error: err } = await supabase.functions.invoke('notify-client', {
      body: {
        order_id: order.id,
        subject: `Your document is on its way — ${order.order_number}`,
        message: `Hi ${order.contact_name || 'there'},\n\nYour document "${order.document_name}" has been sent${f.return_carrier ? ` with ${f.return_carrier}` : ''}.\n${f.return_tracking ? `Tracking number: <strong>${f.return_tracking}</strong>${url ? ` (<a href="${url}">track it here</a>)` : ''}\n` : ''}${hasAddress ? `\nDelivery address:\n${[f.ship_name, f.ship_line1, f.ship_line2, [f.ship_city, f.ship_state, f.ship_zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')}` : ''}`,
      },
    })
    setBusy(false)
    if (err) return setError('The email could not be sent.')
    setMsg(`Tracking emailed to ${clientEmail}.`)
  }

  return (
    <form id="delivery" onSubmit={save} className={`${card} scroll-mt-24`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={label}>Delivery address and tracking</p>
        {hasAddress && <button type="button" onClick={copyAddress} className="text-xs text-[var(--wax)] underline">Copy address</button>}
      </div>
      <p className="mt-1 text-xs text-[var(--slate)]">Where the finished document is sent back. Only staff can see this.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="ship-name" className={label}>Name</label>
          <input id="ship-name" value={f.ship_name || ''} onChange={set('ship_name')} className={`${field} mt-1`} autoComplete="off" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="ship-l1" className={label}>Street address</label>
          <input id="ship-l1" value={f.ship_line1 || ''} onChange={set('ship_line1')} className={`${field} mt-1`} autoComplete="off" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="ship-l2" className={label}>Apartment, suite (optional)</label>
          <input id="ship-l2" value={f.ship_line2 || ''} onChange={set('ship_line2')} className={`${field} mt-1`} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="ship-city" className={label}>City</label>
          <input id="ship-city" value={f.ship_city || ''} onChange={set('ship_city')} className={`${field} mt-1`} autoComplete="off" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="ship-state" className={label}>State</label>
            <input id="ship-state" value={f.ship_state || ''} onChange={set('ship_state')} className={`${field} mt-1`} autoComplete="off" />
          </div>
          <div>
            <label htmlFor="ship-zip" className={label}>ZIP</label>
            <input id="ship-zip" value={f.ship_zip || ''} onChange={set('ship_zip')} className={`${field} mt-1`} autoComplete="off" />
          </div>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="ship-country" className={label}>Country</label>
          <input id="ship-country" value={f.ship_country || ''} onChange={set('ship_country')} className={`${field} mt-1`} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="ship-carrier" className={label}>Sent with</label>
          <select id="ship-carrier" value={f.return_carrier || ''} onChange={set('return_carrier')} className={`${field} mt-1`}>
            <option value="">Not sent yet</option>
            {CARRIERS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="ship-track" className={label}>Tracking number</label>
          <input id="ship-track" value={f.return_tracking || ''} onChange={set('return_tracking')} className={`${field} mt-1`} autoComplete="off" />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={btnDark}>Save</button>
        <button type="button" onClick={emailTracking} disabled={busy || !clientEmail || !(order.return_tracking || f.return_tracking)} className={btnLine}>Email tracking to client</button>
      </div>
      {error && <p className="mt-3 text-sm text-[var(--wax)]">{error}</p>}
      {msg && <p className="mt-3 text-sm text-[var(--complete)]">{msg}</p>}
    </form>
  )
}

export function NotesCard({ orderId, refreshKey }) {
  const { user, profile } = useAuth()
  const [items, setItems] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showEvents, setShowEvents] = useState(true)

  const load = useCallback(async () => {
    const { data } = await supabase.from('order_notes').select('*').eq('order_id', orderId).order('created_at', { ascending: false })
    setItems(data ?? [])
  }, [orderId])

  useEffect(() => { load() }, [load, refreshKey])

  async function add(e) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setBusy(true); setError('')
    const { error: err } = await supabase.from('order_notes').insert({
      order_id: orderId, kind: 'note', author_id: user?.id, author_name: profile?.full_name || profile?.email || user?.email || 'Staff', body,
    })
    setBusy(false)
    if (err) return setError(err.message)
    setText('')
    load()
  }

  const shown = items.filter((i) => showEvents || i.kind === 'note')

  return (
    <div className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={label}>Internal notes and activity</p>
        <label className="flex items-center gap-2 text-xs text-[var(--slate)]">
          <input type="checkbox" checked={showEvents} onChange={(e) => setShowEvents(e.target.checked)} /> Show system activity
        </label>
      </div>
      <p className="mt-1 text-xs text-[var(--slate)]">Notes are only visible to staff. The client never sees them.</p>
      <form onSubmit={add} className="mt-4">
        <label htmlFor="new-note" className="sr-only">Add a note</label>
        <textarea id="new-note" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note, such as: client called, waiting on notarized original…" className={field} />
        <button type="submit" disabled={busy || !text.trim()} className={`${btnDark} mt-2`}>Add note</button>
        {error && <span className="ml-3 text-sm text-[var(--wax)]">{error}</span>}
      </form>
      <ul className="mt-5 space-y-3">
        {shown.length === 0 && <li className="text-sm text-[var(--slate)]">Nothing yet.</li>}
        {shown.map((i) => (
          <li key={i.id} className={i.kind === 'note' ? 'rounded-lg border border-[var(--line)] bg-white/70 p-3' : 'px-1 text-[var(--slate)]'}>
            <p className="font-mono text-[11px] uppercase tracking-wide text-[var(--slate)]">
              {i.author_name || 'Staff'} · {new Date(i.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}{i.kind === 'event' ? ' · activity' : ''}
            </p>
            <p className={`mt-1 whitespace-pre-wrap text-sm ${i.kind === 'note' ? 'text-[var(--ink)]' : ''}`}>{i.body}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---- Progress and next step -------------------------------------------------------------------

// The ordered stages of this order, each with whether it is done
export function orderStages(order, hasCompletedDoc) {
  const steps = SERVICE_STEPS[order.service] || SERVICE_STEPS.notary
  const stages = [{ key: 'paid', label: 'Paid', done: order.payment_status === 'paid', href: '#payment' }]
  for (const k of steps) stages.push({ key: k, label: STEP_LABELS[k], done: Boolean(order[`${k}_complete_date`]), href: '#processing' })
  stages.push({ key: 'doc', label: 'Finished document', done: Boolean(hasCompletedDoc) || ['ready', 'shipped'].includes(order.status), href: '#completed-doc' })
  stages.push({ key: 'shipped', label: 'Shipped', done: order.status === 'shipped', href: '#delivery' })
  stages.push({ key: 'completed', label: 'Completed', done: Boolean(order.completed), href: '#update-status' })
  return stages
}

export function NextStepBanner({ order, hasCompletedDoc, isAdmin }) {
  const stages = orderStages(order, hasCompletedDoc)
  const current = stages.find((s) => !s.done)
  let text = 'Everything is finished. Nothing left to do on this order.'
  let href = ''
  let cta = ''
  let tone = 'ok'
  if (!order.assigned_to && isAdmin) {
    text = 'Nobody owns this order yet. Assign it, or let an agent take it from Open orders.'; href = '#assigned'; cta = 'Assign it'; tone = 'warn'
  } else if (order.payment_status !== 'paid') {
    text = 'Waiting for payment. Send the client a payment link, or record a payment you received.'; href = '#payment'; cta = 'Take payment'; tone = 'warn'
  } else if (order.request_status === 'requested') {
    text = 'Waiting for the client to send the documents you asked for. Check messages for their reply.'; href = '#messages'; cta = 'Open messages'; tone = 'wait'
  } else if (current && SERVICE_STEPS[order.service]?.includes(current.key)) {
    text = `Next step: ${current.label}. ${order.mail_in && current.key === (SERVICE_STEPS[order.service] || [])[0] && order.status === 'received' ? 'This is a mail-in order, so confirm the original has arrived first.' : 'Start it and enter the dates as you go.'}`
    href = '#processing'; cta = 'Go to processing'; tone = 'todo'
  } else if (current?.key === 'doc') {
    text = 'All processing steps are done. Upload the finished document so the client can download it.'; href = '#completed-doc'; cta = 'Upload document'; tone = 'todo'
  } else if (current?.key === 'shipped') {
    text = order.ship_line1 || order.return_tracking
      ? 'Ready to send back. Add the tracking number and set the status to Shipped.'
      : 'Ready to send back. Add the delivery address and tracking number, then set the status to Shipped.'
    href = '#delivery'; cta = 'Add delivery details'; tone = 'todo'
  } else if (current?.key === 'completed') {
    text = 'Shipped. Mark the order completed once the client has it. That sends the final email.'; href = '#update-status'; cta = 'Mark completed'; tone = 'todo'
  }
  const color = tone === 'warn' ? 'border-[var(--wax)]/50 bg-[var(--wax)]/5' : tone === 'wait' ? 'border-[var(--brass)]/50 bg-[var(--brass)]/10' : tone === 'ok' ? 'border-[var(--complete)]/40 bg-[var(--complete)]/10' : 'border-[var(--navy)]/30 bg-[var(--navy)]/5'
  return (
    <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-5 ${color}`}>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--slate)]">What to do now</p>
        <p className="mt-1 text-[15px] font-medium text-[var(--ink)]">{text}</p>
      </div>
      {cta && <a href={href} className="rounded-full bg-[var(--navy)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] transition-colors hover:bg-[var(--wax)]">{cta}</a>}
    </div>
  )
}

export function ProgressStrip({ order, hasCompletedDoc }) {
  const stages = orderStages(order, hasCompletedDoc)
  const currentIndex = stages.findIndex((s) => !s.done)
  return (
    <ol className="mt-4 flex flex-wrap gap-x-1 gap-y-2" aria-label="Order progress">
      {stages.map((s, i) => {
        const done = s.done
        const current = i === currentIndex
        return (
          <li key={s.key} className="flex items-center">
            <a href={s.href} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${done ? 'border-[var(--complete)]/40 bg-[var(--complete)]/10 text-[var(--complete)]' : current ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] text-[var(--slate)] hover:border-[var(--wax)]'}`} aria-current={current ? 'step' : undefined}>
              <span aria-hidden="true">{done ? '✓' : i + 1}</span>{s.label}
            </a>
            {i < stages.length - 1 && <span className="mx-1 text-[var(--line)]" aria-hidden="true">›</span>}
          </li>
        )
      })}
    </ol>
  )
}

// Notes that stay with the staff member while they scroll: a button fixed beside the jump button
// opens a floating panel, so a note can be added from anywhere on the order page.
export function FloatingNotes({ orderId, refreshKey }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <>
      {open && (
        <div role="dialog" aria-label="Internal notes" className="fixed bottom-20 right-5 z-40 flex max-h-[75vh] w-[min(420px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--parchment)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-2">
            <span className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Notes</span>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1 text-xs text-[var(--ink)] hover:text-[var(--wax)]" aria-label="Close notes">Close</button>
          </div>
          <div className="overflow-y-auto p-3 [&>div]:mt-0 [&>div]:border-0 [&>div]:bg-transparent [&>div]:p-2">
            <NotesCard orderId={orderId} refreshKey={refreshKey} />
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="fixed bottom-5 right-36 z-40 rounded-full border border-[var(--ink)]/20 bg-[var(--navy)] px-5 py-3 text-sm font-medium text-[var(--parchment)] shadow-lg hover:bg-[var(--wax)] transition-colors"
      >
        {open ? 'Hide notes' : 'Notes'}
      </button>
    </>
  )
}
