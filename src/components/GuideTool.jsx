import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import CountrySelect from './CountrySelect'
import { HAGUE_COUNTRIES, US_STATES } from '../lib/countries'
import { SERVICE_PRICING, ONLINE_NOTARY, NOTARY_COPY, usd } from '../lib/pricing'
import useFees from '../lib/useFees'

const field = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2.5 text-sm outline-none focus:border-[var(--wax)]'
const NOTARY = '__notary'
const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'

// Public "what do I need?" tool: shows the authentication route and an
// itemized price for a destination country and issuing state, before signup.
export default function GuideTool({ initialCountry = '', compact = false }) {
  const fees = useFees()
  const [country, setCountry] = useState(initialCountry)
  const [state, setState] = useState('')
  const [docType, setDocType] = useState('personal')
  const [notarized, setNotarized] = useState('yes')
  const [notaryKind, setNotaryKind] = useState('')
  const [expedited, setExpedited] = useState(false)

  const needsNotary = state === NOTARY
  const stateName = needsNotary ? '' : state
  const isHague = HAGUE_COUNTRIES.includes(country)
  const service = country ? (isHague ? 'apostille' : 'embassy') : null
  const sp = service ? SERVICE_PRICING[service] : null

  const result = useMemo(() => {
    if (!service) return null
    const sosCents = stateName ? fees.sosByState[stateName] : undefined
    const embCents = !isHague ? fees.embassy[`${country}|${docType}`] : undefined
    const lines = []
    lines.push({ label: `${sp.label} service fee`, amount: sp.price })
    if (expedited) lines.push({ label: `Expedited processing (${sp.expedited})`, amount: sp.expedite })
    if (needsNotary || notarized === 'no') lines.push({ label: `Notarized true copy of a digital document (or ${usd(ONLINE_NOTARY.price)} for a live online notary)`, amount: NOTARY_COPY.price })
    const pending = []
    if (stateName) {
      if (sosCents > 0) lines.push({ label: `${stateName} Secretary of State fee`, amount: sosCents / 100 })
      else pending.push(`${stateName} Secretary of State fee`)
    } else if (needsNotary) {
      pending.push('Secretary of State fee (depends on where it is notarized)')
    } else {
      pending.push('Secretary of State fee (choose your state)')
    }
    if (!isHague) {
      if (embCents > 0) lines.push({ label: `${country} embassy / consulate fee`, amount: embCents / 100 })
      else pending.push(`${country} embassy / consulate fee`)
      pending.push('U.S. State Department authentication fee')
    }
    const total = lines.reduce((s, l) => s + l.amount, 0)
    return { lines, pending, total }
  }, [service, sp, stateName, needsNotary, fees, isHague, country, docType, expedited, notarized])

  const steps = service === 'embassy'
    ? ['Notarization (if needed)', 'State Secretary of State authentication', 'U.S. Department of State authentication', `${country || 'Destination'} embassy or consulate legalization`]
    : ['Notarization (if needed)', 'State Secretary of State apostille']

  return (
    <div className={compact ? '' : 'grid gap-8 md:grid-cols-[1fr_1.1fr]'}>
      <div className="space-y-4 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
        <div>
          <label className={lab} htmlFor="guide-country">Where is the document going?</label>
          <CountrySelect id="guide-country" value={country} onChange={setCountry} />
        </div>
        <div>
          <label className={lab} htmlFor="guide-state">Which U.S. state issued or notarized it?</label>
          <select id="guide-state" value={state} onChange={(e) => setState(e.target.value)} className={field}>
            <option value="">Choose a state…</option>
            <option value={NOTARY}>I need a notary (my document isn’t notarized yet)</option>
            {US_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        {needsNotary && (
          <fieldset className="rounded-xl border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-4">
            <legend className={`${lab} px-1`}>What kind of notary do you need?</legend>
            {[
              ['live', 'Online notary', 'A notary witnesses your live signature over video.'],
              ['copy', 'Notary for a true copy', 'You don’t need to sign in front of a notary. You need a copy of a document certified.'],
            ].map(([v, t, d]) => (
              <label key={v} className="mt-2 flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--line)] bg-white/70 p-3 text-sm has-[:checked]:border-[var(--wax)]">
                <input type="radio" name="guide-notary-kind" value={v} checked={notaryKind === v} onChange={() => setNotaryKind(v)} className="mt-1" />
                <span><strong className="text-[var(--ink)]">{t}</strong><br /><span className="text-[var(--slate)]">{d}</span></span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={lab} htmlFor="guide-type">Document type</label>
            <select id="guide-type" value={docType} onChange={(e) => setDocType(e.target.value)} className={field}>
              <option value="personal">Personal</option>
              <option value="business">Business</option>
            </select>
          </div>
          <div>
            <label className={lab} htmlFor="guide-notarized">Already notarized?</label>
            <select id="guide-notarized" value={needsNotary ? 'no' : notarized} disabled={needsNotary} onChange={(e) => setNotarized(e.target.value)} className={field}>
              <option value="yes">Yes, or it doesn’t need it</option>
              <option value="no">No, I need notarization</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
          <input type="checkbox" checked={expedited} onChange={(e) => setExpedited(e.target.checked)} /> Rush / expedited
        </label>
      </div>

      <div className="rounded-2xl border border-[var(--wax)]/40 bg-white/60 p-6">
        {needsNotary && (
          <div className={service ? 'mb-6 border-b border-[var(--line)] pb-6' : ''}>
            {!notaryKind && <p className="text-sm text-[var(--slate)]">Choose the kind of notary you need to see your next step.</p>}
            {notaryKind === 'live' && (
              <>
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Online notary</p>
                <h3 className="font-display mt-2 text-xl font-semibold text-[var(--ink)]">Sign live on video</h3>
                <p className="mt-2 text-sm text-[var(--slate)]">
                  Pick a time, verify your ID and sign in front of a commissioned notary over a secure video session. You see the price before you pay. Check that the person receiving the document accepts a remote notarization.
                </p>
                <Link to="/online-notary" className="mt-4 inline-block rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Book an online notary</Link>
              </>
            )}
            {notaryKind === 'copy' && (
              <>
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Notarized copy</p>
                <h3 className="font-display mt-2 text-xl font-semibold text-[var(--ink)]">Certified copy</h3>
                <p className="mt-2 text-sm text-[var(--slate)]">
                  What a notary may certify as a copy depends on the document and the state, and we don’t offer notarized copies online yet. Tell us what you have and we’ll confirm your options before you pay for anything.
                </p>
                <Link to="/contact" className="mt-4 inline-block rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Contact us</Link>
              </>
            )}
          </div>
        )}
        {!service ? (
          !needsNotary && <p className="text-sm text-[var(--slate)]">Choose a destination country to see exactly what your document needs and what it costs.</p>
        ) : (
          <>
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">
              {isHague ? `${country} accepts an apostille` : `${country} requires embassy legalization`}
            </p>
            <h3 className="font-display mt-2 text-xl font-semibold text-[var(--ink)]">Your route</h3>
            <ol className="mt-3 space-y-2 text-sm text-[var(--ink)]">
              {steps.map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--wax)] font-mono text-xs text-[var(--wax)]">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-[var(--slate)]">
              Typical turnaround: <strong>{expedited ? sp.expedited : sp.standard}</strong>
            </p>

            <h3 className="font-display mt-6 text-xl font-semibold text-[var(--ink)]">Itemized price, per document</h3>
            <ul className="mt-3 divide-y divide-[var(--line)] text-sm text-[var(--ink)]">
              {result.lines.map((l) => (
                <li key={l.label} className="flex justify-between gap-4 py-2"><span>{l.label}</span><span>{usd(l.amount)}</span></li>
              ))}
              {result.pending.map((p) => (
                <li key={p} className="flex justify-between gap-4 py-2 text-[var(--slate)]"><span>{p}</span><span>confirmed at submission</span></li>
              ))}
              <li className="flex justify-between gap-4 py-2 font-semibold"><span>Total so far</span><span>{usd(result.total)}</span></li>
            </ul>
            <p className="mt-2 text-xs text-[var(--slate)]">
              Government and shipping fees are passed through at cost and shown before you pay. Mail-in shipping is added only when it applies.
            </p>
            <Link
              to="/portal/new"
              className="mt-5 inline-block rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]"
            >
              Start this order
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
