import PromoField from '../components/PromoField'
import { useState, lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import Layout from '../components/Layout'
import Turnstile from '../components/Turnstile'
import useDocumentHead from '../lib/useDocumentHead'
import useJsonLd from '../lib/jsonLd'
import { COURIER_AREAS } from '../lib/courierAreas'
import { supabase } from '../lib/supabaseClient'
import AddressInput from '../components/AddressInput'
import TipPicker from '../components/TipPicker'
import { usd, easternNow, addDays, windowsFor, fmtDay, MAX_DAYS_AHEAD } from '../lib/courier'
const CourierMap = lazy(() => import('../components/CourierMap'))
const MAX_STOPS = 5
const fmtMins = (m) => (m >= 60 ? `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`)

const EMPTY = {
  contact_name: '', contact_email: '', contact_phone: '', item_description: '',
  pickup_address: '', dropoff_address: '', dropoff_contact_name: '', dropoff_contact_phone: '',
  notes: '', rush: false, notify_email: true, pickup_date: '', pickup_window: '',
}

function initialForm() {
  const now = easternNow()
  const w = windowsFor(now.date)
  // After the same-day cutoff, default to tomorrow
  if (w.length === 0) {
    const d = addDays(now.date, 1)
    return { ...EMPTY, pickup_date: d, pickup_window: windowsFor(d)[0].value }
  }
  return { ...EMPTY, pickup_date: now.date, pickup_window: w[0].value }
}


// Delivery options, laid out as choice cards, a day strip and time-window pills.
function DeliveryOptions({ form, setForm, onChange }) {
  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm outline-none focus:border-[var(--wax)]'
  const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'
  const now = easternNow()
  const priorityOk = windowsFor(now.date).some((w) => w.value === 'asap')
  const priority = form.rush && form.pickup_window === 'asap'
  const days = []
  for (let n = 0; n <= MAX_DAYS_AHEAD; n++) {
    const d = addDays(now.date, n)
    if (windowsFor(d).filter((w) => w.value !== 'asap').length > 0) days.push(d)
  }
  const windows = windowsFor(form.pickup_date).filter((w) => w.value !== 'asap')

  function choosePriority() {
    if (!priorityOk) return
    setForm((f) => ({ ...f, rush: true, pickup_date: now.date, pickup_window: 'asap' }))
    onChange()
  }
  function chooseScheduled() {
    const d = days.includes(form.pickup_date) ? form.pickup_date : days[0]
    setForm((f) => ({ ...f, rush: false, pickup_date: d, pickup_window: windowsFor(d).filter((w) => w.value !== 'asap')[0]?.value || '' }))
    onChange()
  }
  function pickDay(d) {
    setForm((f) => {
      const ok = windowsFor(d).filter((w) => w.value !== 'asap')
      return { ...f, rush: false, pickup_date: d, pickup_window: ok.some((w) => w.value === f.pickup_window) ? f.pickup_window : ok[0]?.value || '' }
    })
    onChange()
  }
  const card = (on) => `flex-1 rounded-xl border p-4 text-left transition-colors ${on ? 'border-[var(--navy)] bg-[var(--navy)]/5 ring-1 ring-[var(--navy)]' : 'border-[var(--line)] bg-white/60 hover:border-[var(--navy)]/50'}`
  return (
    <fieldset className="min-w-0">
      <legend className={lab}>Delivery option</legend>
      <div className="mt-1 flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={choosePriority} disabled={!priorityOk} aria-pressed={priority} className={`${card(priority)} disabled:cursor-not-allowed disabled:opacity-50`}>
          <span className="block text-sm font-semibold text-[var(--ink)]">Priority</span>
          <span className="mt-0.5 block text-xs text-[var(--slate)]">
            {priorityOk ? 'We head to you right away. Fastest option, small rush surcharge.' : 'Same-day priority is available until 4 pm ET. Schedule a pickup instead.'}
          </span>
        </button>
        <button type="button" onClick={chooseScheduled} aria-pressed={!priority} className={card(!priority)}>
          <span className="block text-sm font-semibold text-[var(--ink)]">Schedule</span>
          <span className="mt-0.5 block text-xs text-[var(--slate)]">Pick a day and a pickup window. Standard price.</span>
        </button>
      </div>
      {!priority && (
        <div className="mt-4">
          <p className={lab}>Day</p>
          <div className="mt-1 flex gap-2 overflow-x-auto pb-2" role="listbox" aria-label="Pickup day">
            {days.slice(0, 14).map((d) => {
              const on = d === form.pickup_date
              const dt = new Date(`${d}T12:00:00Z`)
              return (
                <button key={d} type="button" role="option" aria-selected={on} onClick={() => pickDay(d)}
                  className={`shrink-0 rounded-xl border px-3.5 py-2 text-center ${on ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] bg-white/60 text-[var(--ink)] hover:border-[var(--navy)]/50'}`}>
                  <span className="block font-mono text-[10px] uppercase tracking-widest opacity-80">{d === now.date ? 'Today' : dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</span>
                  <span className="block text-lg font-semibold leading-tight">{dt.getUTCDate()}</span>
                  <span className="block font-mono text-[10px] uppercase opacity-80">{dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</span>
                </button>
              )
            })}
          </div>
          <details className="mt-1 text-xs text-[var(--slate)]">
            <summary className="cursor-pointer underline">Need a later date?</summary>
            <input type="date" value={form.pickup_date} min={now.date} max={addDays(now.date, MAX_DAYS_AHEAD)} onChange={(e) => e.target.value && pickDay(e.target.value)} className={`${input} mt-2 max-w-[200px]`} />
          </details>
          <p className={`${lab} mt-3`}>Pickup window</p>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="Pickup window">
            {windows.length === 0 && <span className="text-sm text-[var(--slate)]">No windows left that day, pick another.</span>}
            {windows.map((w) => {
              const on = w.value === form.pickup_window
              return (
                <button key={w.value} type="button" role="radio" aria-checked={on} onClick={() => { setForm((f) => ({ ...f, pickup_window: w.value })); onChange() }}
                  className={`rounded-full border px-4 py-2 text-sm ${on ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] bg-white/60 text-[var(--ink)] hover:border-[var(--navy)]/50'}`}>
                  {w.label}
                </button>
              )
            })}
          </div>
        </div>
      )}
      {priority && <p className="mt-3 text-sm text-[var(--ink)]">Pickup: <strong>as soon as possible today</strong>. Your exact price is shown before you pay.</p>}
    </fieldset>
  )
}

export default function CourierService() {
  useDocumentHead({
    title: 'Document Courier in Washington, DC, Maryland & Virginia',
    description:
      'Same-day courier for documents and small packages across Washington, DC, Maryland and Virginia. Get an instant quote by distance, pay online, and track your delivery.',
    path: '/courier-service',
  })
  useJsonLd('courier-service', {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: 'Document and package courier',
    serviceType: 'Courier service',
    description: 'Same-day courier for documents and small packages across Washington, DC, Maryland and Northern Virginia, with instant pricing, online payment and tracking.',
    url: 'https://truedocpros.com/courier-service',
    provider: { '@type': 'ProfessionalService', name: 'True Doc Pros', url: 'https://truedocpros.com' },
    areaServed: COURIER_AREAS.map((a) => ({ '@type': a.kind === 'city' ? 'City' : 'AdministrativeArea', name: a.name })),
  })
  const [form, setForm] = useState(initialForm)
  const [quote, setQuote] = useState(null)
  const [promo, setPromo] = useState(null)
  const [stops, setStops] = useState([]) // [{ id, address, place }]
  const [places, setPlaces] = useState({ pickup: null, dropoff: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [tip, setTip] = useState(0) // cents
  const lastToken = (() => { try { return localStorage.getItem('tdp_last_courier_token') } catch { return null } })()
  const cancelled = new URLSearchParams(window.location.search).get('cancelled')

  const set = (k) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((f) => {
      const next = { ...f, [k]: val }
      if (k === 'pickup_date') {
        const ok = windowsFor(val)
        if (!ok.some((w) => w.value === next.pickup_window)) next.pickup_window = ok[0]?.value || ''
      }
      return next
    })
    if (['pickup_address', 'dropoff_address', 'rush'].includes(k)) setQuote(null)
  }

  const addStop = () => {
    if (stops.length >= MAX_STOPS) return
    setStops((l) => [...l, { id: Math.random().toString(36).slice(2), address: '', place: null }])
    setQuote(null)
  }
  const removeStop = (id) => { setStops((l) => l.filter((x) => x.id !== id)); setQuote(null) }
  const editStop = (id, patch) => { setStops((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x))); setQuote(null) }
  const stopAddresses = () => stops.map((x) => x.address.trim()).filter(Boolean)

  // What the map shows: the priced route once we have it, otherwise the places picked so far
  const mapPoints = quote
    ? quote.points.map((p, i) => ({ lat: p.lat, lng: p.lng, kind: i === 0 ? 'start' : i === quote.points.length - 1 ? 'end' : 'stop' }))
    : [
        places.pickup && { ...places.pickup, kind: 'start' },
        ...stops.map((x) => x.place && { ...x.place, kind: 'stop' }),
        places.dropoff && { ...places.dropoff, kind: 'end' },
      ].filter(Boolean)

  async function getQuote(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setQuote(null)
    const { data, error } = await supabase.functions.invoke('courier-quote', {
      body: { pickup_address: form.pickup_address, dropoff_address: form.dropoff_address, stops: stopAddresses(), rush: form.rush },
    })
    setBusy(false)
    let msg = data?.error
    if (!msg && error) {
      try { msg = (await error.context?.json())?.error } catch { /* ignore */ }
      msg = msg || error.message
    }
    if (msg) return setError(msg)
    setQuote(data)
  }

  async function book() {
    setBusy(true)
    setError('')
    const { data, error } = await supabase.functions.invoke('courier-request-create', {
      body: { ...form, stops: stopAddresses(), captchaToken, tip_cents: tip, promo_code: promo?.code || undefined },
    })
    let msg = data?.error
    if (!msg && error) {
      try { msg = (await error.context?.json())?.error } catch { /* ignore */ }
      msg = msg || error.message
    }
    if (msg || !data?.url) {
      setBusy(false)
      return setError(msg || 'Something went wrong. Please try again.')
    }
    try { localStorage.setItem('tdp_last_courier_token', data.tracking_token) } catch { /* ignore */ }
    window.location.href = data.url
  }

  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm outline-none focus:border-[var(--wax)]'
  const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'

  return (
    <Layout>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] px-6 py-12 text-center text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-12 -bottom-20 h-56 w-56 rounded-full border border-white/10" />
        <p className="relative font-mono text-xs uppercase tracking-[0.2em] text-[var(--gold)]">Courier service · DC, Maryland &amp; Virginia</p>
        <h1 className="font-display relative mx-auto mt-3 max-w-2xl text-4xl font-semibold">
          Documents and packages, picked up and delivered locally.
        </h1>
        <p className="relative mx-auto mt-4 max-w-xl text-white/80">
          You don’t need a notary or apostille to use us. Tell us where to pick up and where to drop off, get an
          instant price based on distance, pay online, and follow your delivery step by step.
        </p>
        <ul className="relative mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-2 text-sm">
          {['Instant price by distance', 'Same-day available', 'Pay online', 'Tracked step by step'].map((t) => (
            <li key={t} className="rounded-full border border-white/25 bg-white/10 px-4 py-1.5">{t}</li>
          ))}
        </ul>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-6 py-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)] lg:gap-14 md:py-12">
        <div className="min-w-0">
          {cancelled && (
            <p className="mb-4 rounded-lg bg-[var(--wax)]/10 p-3 text-sm text-[var(--ink)]">
              Payment was cancelled — your request wasn’t booked. You can request a new quote below.
            </p>
          )}
          <form onSubmit={getQuote} className="space-y-4 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Request a courier</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label className={lab}>Your name</label><input aria-label="Your name" required value={form.contact_name} onChange={set('contact_name')} className={input} /></div>
              <div><label className={lab}>Email</label><input aria-label="Email" type="email" required value={form.contact_email} onChange={set('contact_email')} className={input} /></div>
              <div><label className={lab}>Phone</label><input aria-label="Phone" type="tel" value={form.contact_phone} onChange={set('contact_phone')} className={input} /></div>
            </div>
            <div>
              <label className={lab}>What are we carrying?</label>
              <input aria-label="What are we carrying" required value={form.item_description} onChange={set('item_description')} placeholder="e.g. Sealed envelope with 3 signed contracts" className={input} />
            </div>
            <div>
              <label className={lab}>Pickup address</label>
              <AddressInput required value={form.pickup_address} onChange={set('pickup_address')} onPlace={(p) => setPlaces((x) => ({ ...x, pickup: p }))} placeholder="Start typing a street address…" className={input} label="Pickup address" />
            </div>
            {stops.map((st, i) => (
              <div key={st.id}>
                <div className="flex items-center justify-between">
                  <label className={lab}>Stop {i + 1}</label>
                  <button type="button" onClick={() => removeStop(st.id)} className="text-xs text-[var(--wax)] underline">Remove</button>
                </div>
                <AddressInput required value={st.address} onChange={(e) => editStop(st.id, { address: e.target.value })} onPlace={(p) => setStops((l) => l.map((x) => (x.id === st.id ? { ...x, place: p } : x)))} placeholder="Start typing a street address…" className={input} label={`Stop ${i + 1} address`} />
              </div>
            ))}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={addStop}
                disabled={stops.length >= MAX_STOPS}
                className="rounded-full border border-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                + Add a stop
              </button>
              <span className="text-xs text-[var(--slate)]">{stops.length} of {MAX_STOPS} extra stops{stops.length >= MAX_STOPS ? ' (maximum)' : ''}</span>
            </div>
            <div>
              <label className={lab}>{stops.length > 0 ? 'Final drop-off address' : 'Drop-off address'}</label>
              <AddressInput required value={form.dropoff_address} onChange={set('dropoff_address')} onPlace={(p) => setPlaces((x) => ({ ...x, dropoff: p }))} placeholder="Start typing a street address…" className={input} label="Drop-off address" />
            </div>
            <DeliveryOptions form={form} setForm={setForm} onChange={() => setQuote(null)} />
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={lab}>Recipient name (optional)</label><input aria-label="Recipient name" value={form.dropoff_contact_name} onChange={set('dropoff_contact_name')} className={input} /></div>
              <div><label className={lab}>Recipient phone (optional)</label><input aria-label="Recipient phone" type="tel" value={form.dropoff_contact_phone} onChange={set('dropoff_contact_phone')} className={input} /></div>
            </div>
            <div>
              <label className={lab}>Notes for the courier (optional)</label>
              <textarea aria-label="Notes for the courier" rows={2} value={form.notes} onChange={set('notes')} placeholder="Suite number, front desk instructions, best time…" className={input} />
            </div>
            <div className="space-y-1 text-sm text-[var(--ink)]">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.notify_email} onChange={set('notify_email')} /> Email me updates
              </label>
              <label className="flex items-center gap-2 text-[var(--slate)]">
                <input type="checkbox" disabled /> Text me updates <span className="font-mono text-[10px] uppercase">coming soon</span>
              </label>
            </div>
            {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
            {!quote && (
              <button type="submit" disabled={busy} className="rounded-full bg-[var(--navy)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] disabled:opacity-50">
                {busy ? 'Calculating…' : 'Get my price'}
              </button>
            )}
          </form>

          {quote && (
            <div className="mt-6 rounded-2xl border border-[var(--wax)]/50 bg-white/60 p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Your quote</p>
              <p className="font-display mt-2 text-4xl font-semibold text-[var(--ink)]">{usd(quote.quote_cents)}</p>
              <p className="mt-1 text-sm text-[var(--slate)]">
                {quote.distance_miles} driving miles · about {fmtMins(quote.drive_minutes)} of driving{quote.stops.length > 0 ? ` across ${quote.stops.length + 1} legs` : ''}
              </p>
              <a href="#route-map" className="mt-2 inline-block text-xs text-[var(--wax)] underline">See your route on the map ↓</a>
              {quote.approximate_route && (
                <p className="mt-1 text-xs text-[var(--wax)]">Route service was busy, so distance and time are estimates. Your final price is confirmed at booking.</p>
              )}
              {quote.stops.length > 0 && (
                <ol className="mt-3 space-y-1 text-sm text-[var(--ink)]">
                  {quote.legs.map((l, i) => (
                    <li key={i}>
                      <span className="font-mono text-xs text-[var(--slate)]">{i === 0 ? 'A' : i}</span> → <span className="font-mono text-xs text-[var(--slate)]">{i === quote.legs.length - 1 ? 'B' : i + 1}</span>: {l.miles} mi, about {fmtMins(l.minutes)}
                    </li>
                  ))}
                </ol>
              )}
              <ul className="mt-4 space-y-1 text-sm text-[var(--ink)]">
                <li>Base fee: {usd(quote.breakdown.base_fee_cents)}</li>
                <li>Mileage: {quote.distance_miles} mi × {usd(quote.breakdown.per_mile_cents)} = {usd(quote.breakdown.mileage_cents)}</li>
                {quote.breakdown.minimum_applied && <li>Minimum charge applied: {usd(quote.breakdown.min_fee_cents)}</li>}
                {quote.breakdown.rush_cents > 0 && <li>Rush surcharge: {usd(quote.breakdown.rush_cents)}</li>}
              </ul>
              <p className="mt-4 text-xs text-[var(--slate)]">
                Pickup: {quote.pickup_label}<br />{quote.stops.map((st, i) => <span key={i}>Stop {i + 1}: {st.label}<br /></span>)}Drop-off: {quote.dropoff_label}<br />When: {fmtDay(form.pickup_date)}, {windowsFor(form.pickup_date).find((w) => w.value === form.pickup_window)?.label}
              </p>
              <div className="mt-5 border-t border-[var(--line)] pt-4">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Tip your courier (optional)</p>
                <p className="mb-2 mt-1 text-xs text-[var(--slate)]">100% goes to your courier. You can also tip after delivery.</p>
                <TipPicker value={tip} onChange={setTip} />
                {tip > 0 && <p className="mt-2 text-sm text-[var(--ink)]">Tip: {usd(tip)} · Total: <strong>{usd(quote.quote_cents + tip)}</strong></p>}
              </div>
              <div className="mt-5 border-t border-[var(--line)] pt-4">
                <PromoField scope="courier" email={form.contact_email} value={promo} onChange={setPromo} />
                <p className="mt-2 text-xs text-[var(--slate)]">The discount comes out of our own service fee, so it can be less than the percentage a code advertises (it never lowers your courier's pay).</p>
              </div>
              <Turnstile onVerify={setCaptchaToken} />
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={book} disabled={busy} className="rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
                  {busy ? 'Redirecting to payment…' : `Pay ${usd(quote.quote_cents + tip)} & book`}
                </button>
                <button type="button" onClick={() => setQuote(null)} className="rounded-full border border-[var(--ink)]/25 px-5 py-3 text-sm text-[var(--ink)] hover:border-[var(--wax)]">
                  Change details
                </button>
              </div>
              <p className="mt-3 text-xs text-[var(--slate)]">Driving time is an estimate without traffic and doesn’t include time at each stop.</p>
              <p className="mt-1 text-xs text-[var(--slate)]">Secure card payment through Stripe. You’ll get a private tracking link by email.</p>
            </div>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">How it works</p>
            <ol className="mt-3 space-y-3 text-sm text-[var(--ink)]">
              <li><strong>1. Quote.</strong> Enter your addresses (add up to 5 stops) and see the route, drive time and price instantly.</li>
              <li><strong>2. Book.</strong> Pay securely online.</li>
              <li><strong>3. Track.</strong> Follow each step — assigned, on the way, picked up, delivered.</li>
              <li><strong>4. Proof.</strong> Every handoff is logged with a timestamp, plus a signature or photo.</li>
            </ol>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] p-6 text-sm text-white shadow-sm">
            <p className="font-mono text-xs uppercase tracking-widest text-white/70">Coverage</p>
            <p className="font-display mt-2 text-xl font-semibold text-[var(--gold)]">DC, Maryland and Virginia</p>
            <p className="mt-2 text-white/85">Farther trips? <Link to="/contact" className="text-[var(--gold)] underline">Contact us</Link>.</p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--ink)]">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Courier by area</p>
            <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {COURIER_AREAS.map((a) => (
                <li key={a.slug}><Link to={`/courier/${a.slug}`} className="text-[var(--wax)] underline">Courier in {a.name}</Link></li>
              ))}
            </ul>
          </div>
          {lastToken && (
            <Link to={`/track/${lastToken}`} className="block rounded-2xl border border-[var(--wax)]/40 p-5 text-sm text-[var(--wax)] hover:bg-[var(--wax)]/5">
              Track your most recent courier request →
            </Link>
          )}
          <p className="text-xs text-[var(--slate)]">
            Need documents notarized, apostilled, or legalized too? <Link to="/services" className="text-[var(--wax)] underline">See our document services</Link>.
          </p>
        </aside>
      </section>
      <section id="route-map" className="mx-auto max-w-6xl px-6 pb-16">
        <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white/40">
          <Suspense fallback={<div className="flex h-[340px] items-center justify-center font-mono text-xs text-[var(--slate)] md:h-[440px]">Loading map…</div>}>
            <CourierMap points={mapPoints} line={quote?.line} className="h-[340px] w-full md:h-[440px]" />
          </Suspense>
          <p className="px-4 py-2 text-xs text-[var(--slate)]">
            {quote ? 'Your route, in the order we’ll drive it.' : 'We serve Washington, DC, Maryland and Virginia. Pick your addresses and your route appears here.'}
          </p>
        </div>
      </section>
    </Layout>
  )
}
