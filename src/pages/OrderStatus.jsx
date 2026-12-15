import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import StatusTracker from '../components/StatusTracker'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'

const SERVICE = { apostille: 'Apostille', embassy: 'Embassy legalization', notary: 'Notarization' }
const NOTE = {
  received: 'We have your order and will start work shortly.',
  in_process: 'Your document is being worked on.',
  ready: 'Your document is ready. Log in to your portal to download it.',
  shipped: 'Your document has been shipped or returned.',
}

async function call(body) {
  const { data, error } = await supabase.functions.invoke('order-track', { body })
  if (error || data?.error) {
    let msg = data?.error
    if (!msg && error) { try { msg = (await error.context?.json())?.error } catch { /* ignore */ } }
    throw new Error(msg || 'We could not find that order.')
  }
  return data
}

export default function OrderStatus() {
  useDocumentHead({ title: 'Where is my order?', description: 'Check the status of your True Doc Pros order with your order number and email.', path: '/order-status', noindex: true })
  const { token } = useParams()
  const navigate = useNavigate()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  const [num, setNum] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token) { setOrder(null); return }
    call({ token }).then((d) => { setOrder(d); setError('') }).catch((e) => setError(e.message))
  }, [token])

  const lookup = async (e) => {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const d = await call({ order_number: num, email })
      navigate(d.path || `/order-status/${d.token}`)
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <Layout>
      <section className="mx-auto max-w-xl px-6 py-16">
        {!token && (
          <>
            <h1 className="font-display text-3xl font-semibold text-[var(--ink)]">Where is my order?</h1>
            <p className="mt-2 text-sm text-[var(--slate)]">Enter your order number (it starts with TD- and is in your confirmation emails) and the email you used. Works for document orders, courier deliveries and online notary appointments. No login needed.</p>
            <form onSubmit={lookup} className="mt-6 space-y-4">
              <input required aria-label="Order number" placeholder="Order number, e.g. TD-1001" value={num} onChange={(e) => setNum(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-3 text-sm uppercase outline-none focus:border-[var(--wax)]" />
              <input required type="email" aria-label="Email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-3 text-sm outline-none focus:border-[var(--wax)]" />
              {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
              <button disabled={busy} className="w-full rounded-full bg-[var(--navy)] px-6 py-3.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] disabled:opacity-60">{busy ? 'Looking…' : 'Check status'}</button>
            </form>
            <p className="mt-6 text-sm text-[var(--slate)]">You don’t need an account for this. Your order number (starting with TD-) is in your confirmation email. Have an account? <Link to="/portal" className="text-[var(--wax)] underline">Open your portal</Link> to see all your orders, download documents and message us.</p>
          </>
        )}
        {token && error && (
          <div className="text-center">
            <h1 className="font-display text-2xl font-semibold text-[var(--ink)]">{error}</h1>
            <Link to="/order-status" className="mt-4 inline-block text-sm text-[var(--wax)] underline">Look up an order</Link>
          </div>
        )}
        {token && order && (
          <>
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Order {order.order_number}</p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[var(--ink)]">{order.document_name}</h1>
            <p className="mt-1 text-sm text-[var(--slate)]">
              {SERVICE[order.service] || order.service}{order.destination_country ? ` for ${order.destination_country}` : ''}{order.expedited ? ' · expedited' : ''}
            </p>
            <div className="mt-8 rounded-xl border border-[var(--line)] p-5">
              {!order.paid && <p className="mb-4 rounded-lg bg-[var(--brass)]/10 px-3 py-2 text-sm text-[var(--ink)]">Payment is still needed before we start. <Link to={`/portal`} className="text-[var(--wax)] underline">Log in to finish</Link>.</p>}
              {order.mail_in && !order.arrived && <p className="mb-4 text-sm text-[var(--ink)]">We’re waiting for your mailed original to arrive.</p>}
              <StatusTracker status={order.status} />
              <p className="mt-5 text-sm text-[var(--ink)]">{order.completed ? 'Your order is complete. Thank you!' : NOTE[order.status]}</p>
              <p className="mt-3 font-mono text-xs text-[var(--slate)]">
                Placed {new Date(order.created_at).toLocaleDateString()}
                {order.needed_by_date ? ` · Needed by ${new Date(order.needed_by_date + 'T00:00:00').toLocaleDateString()}` : ''}
              </p>
            </div>
            <p className="mt-6 text-sm text-[var(--slate)]">To download documents or message our team, <Link to={`/portal`} className="text-[var(--wax)] underline">log in to your portal</Link>. Questions? <Link to="/contact" className="text-[var(--wax)] underline">Contact us</Link>.</p>
          </>
        )}
      </section>
    </Layout>
  )
}
