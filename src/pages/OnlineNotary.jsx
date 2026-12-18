import PromoField from '../components/PromoField'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import Turnstile from '../components/Turnstile'
import BookingCalendar from '../components/BookingCalendar'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'
import { usd, dayKey, fmtWhen } from '../lib/ron'
import { ONLINE_NOTARY } from '../lib/pricing'

const FAQ = [
  ['What do I need?', 'A valid government-issued photo ID for every signer, a computer or phone with a camera, microphone and internet, and your document as a PDF or clear photo. Do not sign it beforehand.'],
  ['Where can I be?', 'Anywhere. The notary is physically in Maryland during your session, and you join by video from wherever you are.'],
  ['Is it legally valid?', 'A remote online notarization performed by a commissioned Maryland notary on an approved platform is a recognized notarial act in Maryland. Some receiving offices and countries set their own rules, so ask whoever requested your document if you are unsure.'],
  ['What if I need an apostille or embassy legalization after?', 'We can do that too. Order it after your session, or start with our document guide.'],
  ['What if I need to cancel?', 'Contact us as soon as you can. If your appointment is cancelled by us, you are refunded in full.'],
]

export default function OnlineNotary() {
  useDocumentHead({
    title: 'Online Notary — Remote Notarization by a Maryland Notary',
    description:
      'Get documents notarized online by video from anywhere. Book a time, pay securely, and meet a commissioned Maryland remote online notary.',
    path: '/online-notary',
  })
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [day, setDay] = useState('')
  const [slot, setSlot] = useState('')
  const [promo, setPromo] = useState(null)
  const [form, setForm] = useState({
    contact_name: '', contact_email: '', contact_phone: '', document_description: '', signer_count: 1, document_count: 1, notes: '', agree: false,
  })
  const [busy, setBusy] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const cancelled = new URLSearchParams(window.location.search).get('cancelled')
  const lastToken = (() => { try { return localStorage.getItem('tdp_last_ron_token') } catch { return null } })()

  useEffect(() => {
    supabase.functions.invoke('ron-info').then(({ data, error: e }) => {
      if (e || data?.error) return setError('We couldn’t load availability. Please refresh or contact us.')
      setInfo(data)
    })
  }, [])

  const days = useMemo(() => {
    const map = new Map()
    for (const iso of info?.slots || []) {
      const k = dayKey(iso)
      if (!map.has(k)) map.set(k, [])
      map.get(k).push(iso)
    }
    return [...map.entries()]
  }, [info])

  useEffect(() => {
    if (days.length && !day) setDay(days[0][0])
  }, [days, day])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function book(e) {
    e.preventDefault()
    if (!slot) return setError('Please choose a time.')
    setBusy(true)
    setError('')
    const { data, error: err } = await supabase.functions.invoke('ron-request-create', {
      body: { ...form, slot_start: slot, captchaToken, promo_code: promo?.code || undefined },
    })
    let msg = data?.error
    if (!msg && err) {
      try { msg = (await err.context?.json())?.error } catch { /* ignore */ }
      msg = msg || err.message
    }
    if (msg || !data?.url) {
      setBusy(false)
      setSlot('')
      supabase.functions.invoke('ron-info').then(({ data: d }) => d && setInfo(d))
      return setError(msg || 'Something went wrong. Please try again.')
    }
    try { localStorage.setItem('tdp_last_ron_token', data.tracking_token) } catch { /* ignore */ }
    window.location.href = data.url
  }

  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm outline-none focus:border-[var(--wax)]'
  const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'
  const extraDocs = info?.extra_doc_cents > 0 ? Math.max(0, Number(form.document_count) - 1) : 0
  const totalNow = (info?.total_cents || 0) + extraDocs * (info?.extra_doc_cents || 0)
  const p = info?.profile

  return (
    <Layout>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] px-6 py-12 text-center text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-12 -bottom-20 h-56 w-56 rounded-full border border-white/10" />
        <p className="relative font-mono text-xs uppercase tracking-[0.2em] text-[var(--gold)]">Online notary · Remote notarization</p>
        <h1 className="font-display relative mx-auto mt-3 max-w-2xl text-4xl font-semibold">
          Get documents notarized by video, from anywhere.
        </h1>
        <p className="relative mx-auto mt-4 max-w-xl text-white/80">
          Book a time, pay securely, and meet a commissioned Maryland remote online notary. No travel, no waiting room.
        </p>
        <ul className="relative mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-2 text-sm">
          {[`$${ONLINE_NOTARY.price} per notarization`, 'Live video session', 'Maryland remote notary', 'Notarized PDF delivered online'].map((t) => (
            <li key={t} className="rounded-full border border-white/25 bg-white/10 px-4 py-1.5">{t}</li>
          ))}
        </ul>
      </section>

      <section className="mx-auto grid max-w-5xl gap-10 px-6 py-14 md:grid-cols-[1.4fr_1fr]">
        <div>
          {cancelled && (
            <p className="mb-4 rounded-lg bg-[var(--wax)]/10 p-3 text-sm text-[var(--ink)]">
              Payment was cancelled, so nothing was booked. You can choose a time again below.
            </p>
          )}

          {!info && !error && <p className="font-mono text-sm text-[var(--slate)]">Loading availability…</p>}

          {info && !info.accepting && (
            <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
              <p className="font-display text-xl font-semibold text-[var(--ink)]">Online bookings open soon</p>
              <p className="mt-2 text-sm text-[var(--slate)]">
                We’re finishing setup. In the meantime you can still use our <Link to="/portal/new" className="text-[var(--wax)] underline">document services</Link> or <Link to="/contact" className="text-[var(--wax)] underline">contact us</Link> to arrange a notarization.
              </p>
            </div>
          )}

          {info?.accepting && (
            <form onSubmit={book} className="space-y-6">
              <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">1. Choose a time (Eastern)</p>
                {days.length === 0 && !(info.filled || []).length ? (
                  <p className="mt-3 text-sm text-[var(--slate)]">No times are open right now. Please check back soon or <Link to="/contact" className="text-[var(--wax)] underline">contact us</Link>.</p>
                ) : (
                  <>
                    <BookingCalendar open={info.slots} filled={info.filled || []} day={day} onDay={setDay} slot={slot} onSlot={setSlot} />
                    {slot && <p className="mt-3 text-sm text-[var(--ink)]">Selected: <strong>{fmtWhen(slot)}</strong> · about {info.slot_minutes} minutes</p>}
                  </>
                )}
              </div>

              <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">2. Your details</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className={lab}>Your name</label><input required value={form.contact_name} onChange={set('contact_name')} className={input} /></div>
                  <div><label className={lab}>Email</label><input type="email" required value={form.contact_email} onChange={set('contact_email')} className={input} /></div>
                  <div><label className={lab}>Phone</label><input type="tel" value={form.contact_phone} onChange={set('contact_phone')} className={input} /></div>
                  <div><label className={lab}>Number of signers</label>
                    <select value={form.signer_count} onChange={set('signer_count')} className={input}>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                  {info.extra_doc_cents > 0 && (
                    <div><label className={lab}>Number of documents</label>
                      <select value={form.document_count} onChange={set('document_count')} className={input}>
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                      </select>
                      <span className="mt-1 block text-[11px] text-[var(--slate)]">{usd(info.extra_doc_cents)} for each document after the first</span>
                    </div>
                  )}
                </div>
                <div>
                  <label className={lab}>What are we notarizing?</label>
                  <input required value={form.document_description} onChange={set('document_description')} placeholder="e.g. Power of attorney, 3 pages" className={input} />
                </div>
                <div>
                  <label className={lab}>Anything the notary should know (optional)</label>
                  <textarea rows={2} value={form.notes} onChange={set('notes')} className={input} />
                </div>
                <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
                  <input type="checkbox" required checked={form.agree} onChange={set('agree')} className="mt-1" />
                  <span>Every signer is 18 or older, has a valid government-issued photo ID, and will join with a camera and microphone. I understand the notary may decline a request, and that I should not sign the document beforehand.</span>
                </label>
              </div>

              <div className="rounded-2xl border border-[var(--wax)]/50 bg-white/60 p-6">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">3. Pay and book</p>
                <p className="font-display mt-2 text-4xl font-semibold text-[var(--ink)]">{usd(totalNow)}</p>
                <ul className="mt-2 space-y-1 text-sm text-[var(--slate)]">
                  <li>Notary fee: {usd(info.notary_fee_cents)}</li>
                  {info.service_fee_cents > 0 && <li>Service fee: {usd(info.service_fee_cents)}</li>}
                  {extraDocs > 0 && <li>{extraDocs} additional document{extraDocs > 1 ? 's' : ''}: {usd(extraDocs * (info.extra_doc_cents || 0))}</li>}
                </ul>
                <div className="mt-4">
                  <PromoField scope="notary" email={form.contact_email} value={promo} onChange={setPromo} />
                  <p className="mt-2 text-xs text-[var(--slate)]">The discount comes out of our own service fee, so it can be less than the percentage a code advertises (it never lowers the notary's pay).</p>
                </div>
                <Turnstile onVerify={setCaptchaToken} />
                {error && <p role="alert" className="mt-3 text-sm text-[var(--wax)]">{error}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={busy || !slot} className="rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
                    {busy ? 'Redirecting to payment…' : `Pay ${usd(totalNow)} & book`}
                  </button>
                  {!slot && <span className="text-xs text-[var(--slate)]">Choose a time first</span>}
                </div>
                <p className="mt-3 text-xs text-[var(--slate)]">Secure card payment through Stripe. We hold your time for 30 minutes while you pay.</p>
              </div>
            </form>
          )}
          {error && !info?.accepting && <p role="alert" className="mt-3 text-sm text-[var(--wax)]">{error}</p>}
        </div>

        <aside className="space-y-6">
          {p?.display_name && (
            <div className="rounded-2xl bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] p-6 text-white shadow-sm">
              <p className="font-mono text-xs uppercase tracking-widest text-white/70">Your notary</p>
              <p className="font-display mt-2 text-2xl font-semibold text-[var(--gold)]">{p.display_name}</p>
              {p.bio && <p className="mt-2 text-sm text-white/80">{p.bio}</p>}
              <ul className="mt-3 space-y-1 text-sm text-white/90">
                {p.remote_registered && <li>✓ Registered Maryland remote notary</li>}
                {p.commission_number && <li>Commission no. {p.commission_number}</li>}
                {p.commission_expires && <li>Commission expires {new Date(`${p.commission_expires}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</li>}
                {p.platform && <li>Sessions held on {p.platform}</li>}
              </ul>
            </div>
          )}
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">What you need</p>
            <ul className="mt-3 space-y-2 text-sm text-[var(--ink)]">
              <li>✓ A valid government-issued photo ID</li>
              <li>✓ A phone or computer with camera and microphone</li>
              <li>✓ Your document, unsigned, ready to sign on camera</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">How it works</p>
            <ol className="mt-3 space-y-3 text-sm text-[var(--ink)]">
              <li><strong>1. Book.</strong> Pick a time and pay securely.</li>
              <li><strong>2. Prepare.</strong> Have your photo ID and document ready.</li>
              <li><strong>3. Meet.</strong> At your time, open your private page and click Start your notarization.</li>
              <li><strong>4. Done.</strong> Your notarized document is delivered electronically.</li>
            </ol>
          </div>
          {lastToken && (
            <Link to={`/ron/${lastToken}`} className="block rounded-2xl border border-[var(--wax)]/40 p-5 text-sm text-[var(--wax)] hover:bg-[var(--wax)]/5">
              Open your most recent appointment →
            </Link>
          )}
        </aside>
      </section>

      <section className="border-t border-[var(--line)] bg-[var(--parchment-dim)] px-6 py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Common questions</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="rounded-xl border border-[var(--line)] bg-white/60 p-4">
                <summary className="cursor-pointer font-medium text-[var(--ink)]">{q}</summary>
                <p className="mt-2 text-sm text-[var(--slate)]">{a}{q.startsWith('What if I need an apostille') && <> <Link to="/guide" className="text-[var(--wax)] underline">Open the document guide</Link>.</>}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </Layout>
  )
}
