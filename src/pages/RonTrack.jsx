import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Layout from '../components/Layout'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'
import { usdExact, fmtWhen, icsDataUrl } from '../lib/ron'

// Shows Proof's EasyLink button. Their script turns an <a class="notarize-easy-link"> into the button,
// so the link is added first and the script is loaded after it is on the page.
function EasyLinkButton({ href, apiKey, host }) {
  const ref = useRef(null)
  useEffect(() => {
    const old = document.getElementById('ron-easylink-script')
    if (old) old.remove()
    const s = document.createElement('script')
    s.id = 'ron-easylink-script'
    s.src = 'https://static.notarize.com/notarize.latest.min.js'
    s.async = true
    document.body.appendChild(s)
    return () => s.remove()
  }, [href, apiKey, host])
  return (
    <div ref={ref} className="mt-4">
      <a className="notarize-easy-link" href={href} data-api-key={apiKey} data-host={host}>Start your notarization</a>
    </div>
  )
}

export default function RonTrack() {
  useDocumentHead({ title: 'Your online notary appointment', description: 'Your private online notary appointment page.', path: '/ron', noindex: true })
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const justPaid = new URLSearchParams(window.location.search).get('paid')

  const load = useCallback(async () => {
    const { data: d, error: e } = await supabase.functions.invoke('ron-track', { body: { token } })
    if (e || d?.error) {
      let msg = d?.error
      if (!msg && e) { try { msg = (await e.context?.json())?.error } catch { /* ignore */ } }
      setError(msg || 'We couldn’t find that appointment link.')
      return
    }
    setError('')
    setData(d)
  }, [token])

  useEffect(() => {
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [load])

  if (error) {
    return (
      <Layout>
        <section className="mx-auto max-w-xl px-6 py-24 text-center">
          <p className="text-[var(--ink)]">{error}</p>
          <Link to="/online-notary" className="mt-4 inline-block text-[var(--wax)] underline">Book an online notary</Link>
        </section>
      </Layout>
    )
  }
  if (!data) return <Layout><div className="flex min-h-[50vh] items-center justify-center font-mono text-sm text-[var(--slate)]">Loading…</div></Layout>

  const r = data.request
  const title = {
    pending_payment: 'Awaiting payment',
    expired: 'This booking expired',
    booked: `Hi ${r.first_name}, you’re booked`,
    completed: 'Your notarization is complete',
    no_show: 'Session missed',
    cancelled: 'Appointment cancelled',
  }[r.status]

  return (
    <Layout>
      <section className="border-b border-[var(--line)] px-6 py-10">
        <div className="mx-auto max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Online notary · {r.order_number}</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">{title}</h1>
          <p className="mt-1 text-sm text-[var(--slate)]">{r.document_description}</p>
          {justPaid && r.status === 'pending_payment' && (
            <p className="mt-3 rounded-lg bg-[var(--brass)]/10 p-3 text-sm text-[var(--ink)]">Confirming your payment… this page updates automatically.</p>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-2xl space-y-6 px-6 py-8">
        {r.status === 'booked' && (
          <div className="rounded-2xl border border-[var(--wax)]/50 bg-white/60 p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Your appointment</p>
            <p className="font-display mt-2 text-2xl font-semibold text-[var(--ink)]">{fmtWhen(r.slot_start)}</p>
            {data.notary_name && <p className="mt-1 text-sm text-[var(--slate)]">with {data.notary_name}</p>}

            {data.button_open && data.easylink ? (
              <div className="mt-4">
                <p className="text-sm text-[var(--ink)]">It’s time. Click the button below to start. You’ll upload your document, verify your ID, and meet the notary by video.</p>
                <EasyLinkButton href={data.easylink.href} apiKey={data.easylink.api_key} host={data.easylink.host} />
                <p className="mt-3 text-xs text-[var(--slate)]">If the button doesn’t appear, refresh this page or <Link to="/contact" className="text-[var(--wax)] underline">contact us</Link>.</p>
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-[var(--parchment-dim)] p-3 text-sm text-[var(--ink)]">
                Your start button appears here 10 minutes before your appointment. Keep this page bookmarked.
              </p>
            )}

            <a
              href={icsDataUrl({
                start: r.slot_start, minutes: r.slot_minutes, title: 'Online notary appointment',
                description: `Open your appointment page to start: ${window.location.origin}/ron/${token}`, url: `${window.location.origin}/ron/${token}`,
              })}
              download="online-notary-appointment.ics"
              className="mt-4 inline-block text-sm text-[var(--wax)] underline"
            >
              Add to my calendar
            </a>
          </div>
        )}

        {r.status === 'cancelled' && (
          <div className="rounded-2xl border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-6 text-sm text-[var(--ink)]">
            This appointment was cancelled. {r.refunded ? `${usdExact(r.amount_cents)} was refunded to your card (allow 5–10 business days).` : 'You were not charged.'}{' '}
            <Link to="/online-notary" className="text-[var(--wax)] underline">Book a new time</Link>
          </div>
        )}
        {r.status === 'completed' && (
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)]">
            Your notarized document is delivered electronically through the notary platform. Need it apostilled or legalized for use abroad?{' '}
            <Link to="/guide" className="text-[var(--wax)] underline">See what you need</Link>.
          </div>
        )}
        {(r.status === 'expired' || r.status === 'pending_payment') && r.status !== 'pending_payment' && (
          <p className="text-sm text-[var(--ink)]">Your time was released because payment wasn’t completed. <Link to="/online-notary" className="text-[var(--wax)] underline">Choose a new time</Link>.</p>
        )}

        <div className="grid gap-4 rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)] sm:grid-cols-2">
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">When</p><p>{fmtWhen(r.slot_start)}</p></div>
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Signers</p><p>{r.signer_count}</p></div>
          <div><p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Total</p><p>{usdExact(r.amount_cents)}{r.status === 'pending_payment' ? ' (unpaid)' : r.refunded ? ' (refunded)' : r.paid_at ? ' (paid)' : ''}</p></div>
        </div>

        {r.status === 'booked' && (
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)]">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Before your session</p>
            <ul className="mt-3 list-disc space-y-1 pl-5">
              <li>Government-issued photo ID for every signer</li>
              <li>Computer or phone with camera, microphone and a stable connection</li>
              <li>Your document as a PDF or clear photo. Don’t sign it yet</li>
              <li>A quiet, well-lit place where you can be seen</li>
            </ul>
          </div>
        )}
        <p className="text-center text-xs text-[var(--slate)]">Bookmark this page. It’s your private link. Questions? <Link to="/contact" className="text-[var(--wax)] underline">Contact us</Link>.</p>
      </section>
    </Layout>
  )
}
