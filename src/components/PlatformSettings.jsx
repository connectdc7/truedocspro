import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const usd = (c) => `$${((c || 0) / 100).toFixed(2)}`

// Admin-only panel: the flat per-job platform fee, how couriers are picked, and a view of
// every provider's Stripe connection with what they have been paid directly.
export default function PlatformSettings() {
  const [ps, setPs] = useState(null)
  const [feeText, setFeeText] = useState('')
  const [addrText, setAddrText] = useState('')
  const [reviewText, setReviewText] = useState('')
  const [pctText, setPctText] = useState('0')
  const [docFeeText, setDocFeeText] = useState('0.00')
  const [docPriceText, setDocPriceText] = useState('0.00')
  const [maxNotary, setMaxNotary] = useState(0)
  const [providers, setProviders] = useState([])
  const [stats, setStats] = useState({})
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [{ data: s }, { data: p }, { data: cr }, { data: rr }, { data: rs }] = await Promise.all([
      supabase.from('platform_settings').select('*').eq('id', 1).maybeSingle(),
      supabase.from('profiles').select('id, full_name, email, is_courier, is_notary, courier_available, stripe_account_id, stripe_payouts_enabled, stripe_details_submitted').or('is_courier.eq.true,is_notary.eq.true'),
      supabase.from('courier_requests').select('courier_id, status, quote_cents, application_fee_cents, stripe_account_id').in('status', ['paid', 'assigned', 'en_route', 'picked_up', 'completed']),
      supabase.from('ron_requests').select('status, amount_cents, application_fee_cents, stripe_account_id').in('status', ['booked', 'completed']),
      supabase.from('ron_settings').select('extra_doc_cents, max_notary_fee_cents').eq('id', 1).maybeSingle(),
    ])
    if (s) { setPs(s); setFeeText((s.job_fee_cents / 100).toFixed(2)); setAddrText(s.mail_in_address || ''); setReviewText(s.google_review_url || ''); setPctText(String(Number(s.courier_fee_pct || 0))); setDocFeeText(((s.ron_fee_per_extra_doc_cents || 0) / 100).toFixed(2)) }
    if (rs) { setDocPriceText(((rs.extra_doc_cents || 0) / 100).toFixed(2)); setMaxNotary(rs.max_notary_fee_cents || 0) }
    setProviders(p || [])
    const st = {}
    for (const r of cr || []) {
      if (!r.courier_id || !r.stripe_account_id) continue
      const x = (st[r.courier_id] ||= { jobs: 0, gross: 0, fees: 0 })
      x.jobs += 1; x.gross += r.quote_cents || 0; x.fees += r.application_fee_cents || 0
    }
    const ron = { jobs: 0, gross: 0, fees: 0 }
    for (const r of rr || []) {
      if (!r.stripe_account_id) continue
      ron.jobs += 1; ron.gross += r.amount_cents || 0; ron.fees += r.application_fee_cents || 0
    }
    st.__ron = ron
    setStats(st)
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (window.location.hash === '#settings') {
      setOpen(true)
      setTimeout(() => document.getElementById('settings')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400)
    }
  }, [])

  async function save(patch) {
    setBusy(true); setError(''); setMsg('')
    const { error: e } = await supabase.from('platform_settings').update(patch).eq('id', 1)
    setBusy(false)
    if (e) return setError(e.message)
    setMsg('Saved.')
    load()
  }

  function saveFee() {
    const n = Number(String(feeText).replace(/[^0-9.]/g, ''))
    if (!Number.isFinite(n) || n < 0 || n > 100) return setError('Enter a fee between $0 and $100.')
    save({ job_fee_cents: Math.round(n * 100) })
  }

  function savePct() {
    const n = Number(String(pctText).replace(/[^0-9.]/g, ''))
    if (!Number.isFinite(n) || n < 0 || n > 50) return setError('Enter a percentage between 0 and 50.')
    save({ courier_fee_pct: n })
  }
  function saveDocFee() {
    const n = Number(String(docFeeText).replace(/[^0-9.]/g, ''))
    if (!Number.isFinite(n) || n < 0 || n > 100) return setError('Enter an amount between $0 and $100.')
    save({ ron_fee_per_extra_doc_cents: Math.round(n * 100) })
  }
  async function saveDocPrice() {
    const n = Number(String(docPriceText).replace(/[^0-9.]/g, ''))
    if (!Number.isFinite(n) || n < 0 || Math.round(n * 100) > maxNotary) return setError(`Enter an amount between $0 and the notary fee cap (${usd(maxNotary)}).`)
    setBusy(true); setError(''); setMsg('')
    const { error: e } = await supabase.from('ron_settings').update({ extra_doc_cents: Math.round(n * 100) }).eq('id', 1)
    setBusy(false)
    if (e) return setError(e.message)
    setMsg('Saved.'); load()
  }

  if (!ps) return null
  const couriers = providers.filter((p) => p.is_courier)
  const notaries = providers.filter((p) => p.is_notary)
  const input = 'mt-1 rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
  const badge = (p) => (p.stripe_payouts_enabled ? ['Ready to take payments', 'bg-[var(--complete)] text-white'] : p.stripe_account_id ? ['Setup not finished', 'bg-[var(--navy)] text-[var(--parchment)]'] : ['Not connected', 'bg-[var(--line)] text-[var(--slate)]'])

  const row = (p, s) => {
    const [label, cls] = badge(p)
    return (
      <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span><strong>{p.full_name || p.email}</strong>{p.full_name ? <span className="text-[var(--slate)]"> · {p.email}</span> : null}</span>
        <span className="flex flex-wrap items-center gap-3">
          {s && <span className="text-xs text-[var(--slate)]">{s.jobs} paid job{s.jobs === 1 ? '' : 's'} · {usd(s.gross)} collected · {usd(s.fees)} your fees</span>}
          <span className={`rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-wide ${cls}`}>{label}</span>
          {p.is_courier && p.courier_available === false && <span className="rounded-full bg-amber-100 px-3 py-1 font-mono text-[10px] uppercase tracking-wide text-amber-900">Off today</span>}
        </span>
      </li>
    )
  }

  return (
    <div id="settings" className="scroll-mt-6 rounded-2xl border border-[var(--line)] bg-white/40 p-5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between text-left">
        <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--wax)]">Payments &amp; fees (admin)</span>
        <span className="text-xs text-[var(--slate)]">{open ? 'Hide' : `Platform fee ${usd(ps.job_fee_cents)} per job · show`}</span>
      </button>
      {open && (
        <div className="mt-4 space-y-5 text-sm text-[var(--ink)]">
          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Flat fee you keep per courier job and online notary session</label>
            <div className="flex items-center gap-2">
              <span>$</span>
              <input value={feeText} onChange={(e) => setFeeText(e.target.value)} inputMode="decimal" className={`${input} w-28`} />
              <button type="button" disabled={busy} onClick={saveFee} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save fee</button>
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">Applies to new bookings from now on. It is taken automatically when the customer pays and never exceeds the job price.</p>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Courier jobs: also take a percentage</label>
            <div className="flex items-center gap-2">
              <input value={pctText} onChange={(e) => setPctText(e.target.value)} inputMode="decimal" className={`${input} w-20`} />
              <span>% of the delivery price</span>
              <button type="button" disabled={busy} onClick={savePct} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save</button>
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">Each courier job pays you the larger of the flat fee above and this percentage (tips are never charged). Leave at 0 to keep the flat fee only. Example at 12%: a $30 job keeps $5, a $100 job keeps $12.</p>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Online notary: extra documents in one session</label>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex items-center gap-2">Client pays $<input value={docPriceText} onChange={(e) => setDocPriceText(e.target.value)} inputMode="decimal" className={`${input} w-24`} /><button type="button" disabled={busy} onClick={saveDocPrice} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save</button></span>
              <span className="flex items-center gap-2">You keep $<input value={docFeeText} onChange={(e) => setDocFeeText(e.target.value)} inputMode="decimal" className={`${input} w-24`} /><button type="button" disabled={busy} onClick={saveDocFee} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save</button></span>
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">Per additional document beyond the first. While the client price is $0, the booking form does not ask for a document count. The client price can’t exceed the notary fee cap ({usd(maxNotary)}); the notary receives it minus your amount. Confirm with the Maryland Secretary of State before charging for extra documents.</p>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Who gets new courier bookings</label>
            <div className="flex flex-wrap items-center gap-3">
              <select value={ps.courier_assignment === 'fixed' ? 'fixed' : 'auto'} onChange={(e) => save({ courier_assignment: e.target.value })} className={input}>
                <option value="auto">Automatic — courier with the fewest open jobs</option>
                <option value="fixed">Always the same courier</option>
              </select>
              {ps.courier_assignment === 'fixed' && (
                <select value={ps.fixed_courier_id || ''} onChange={(e) => save({ fixed_courier_id: e.target.value || null })} className={input}>
                  <option value="">Choose courier…</option>
                  {couriers.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
                </select>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--slate)]">Only couriers who finished Stripe setup and are marked available can be picked. Customers pay the picked courier directly.</p>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Mailing address for clients who mail in a notarized original</label>
            <textarea rows={3} value={addrText} onChange={(e) => setAddrText(e.target.value)} className={`${input} block w-full max-w-sm`} placeholder={'True Doc Pros\nStreet address\nCity, State ZIP'} />
            <button type="button" disabled={busy} onClick={() => save({ mail_in_address: addrText.trim() || null })} className="mt-2 rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save address</button>
            <p className="mt-1 text-xs text-[var(--slate)]">Never shown on the website. It is emailed to each client when they request to mail in. Leave it blank and you’ll get an alert to send it by hand.</p>
          </div>

          <div>
            <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]" htmlFor="review-url">Google review link</label>
            <input id="review-url" type="url" value={reviewText} onChange={(e) => setReviewText(e.target.value)} className={`${input} block w-full max-w-sm`} placeholder="https://g.page/r/…/review" />
            <button type="button" disabled={busy} onClick={() => { const v = reviewText.trim(); if (v && !/^https:\/\//i.test(v)) { setError('The review link must start with https://'); return } save({ google_review_url: v || null }) }} className="mt-2 rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save link</button>
            <p className="mt-1 text-xs text-[var(--slate)]">When set, the “order completed” and “package delivered” emails include a “Leave us a review” button. Leave it blank to turn that off. Find your link in Google Business Profile → Get more reviews.</p>
          </div>

          <label className="flex items-start gap-2">
            <input type="checkbox" checked={!!ps.auto_offer} onChange={(e) => save({ auto_offer: e.target.checked })} className="mt-1" />
            <span>Send the job offer to the picked courier automatically after payment<br /><span className="text-xs text-[var(--slate)]">Off: each paid job waits on the dispatch board for you to approve the pick or switch courier.</span></span>
          </label>

          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Providers and their Stripe accounts</p>
            <ul className="divide-y divide-[var(--line)]">
              {couriers.map((p) => row(p, stats[p.id]))}
              {notaries.map((p) => row(p, stats.__ron))}
              {couriers.length + notaries.length === 0 && <li className="py-2 text-xs text-[var(--slate)]">No couriers or notaries yet.</li>}
            </ul>
            <p className="mt-1 text-xs text-[var(--slate)]">Totals count jobs paid directly to the provider. Full payment detail is in the Stripe dashboard under Connect.</p>
          </div>
          {msg && <p className="text-[var(--complete)]">{msg}</p>}
          {error && <p className="text-[var(--wax)]">{error}</p>}
        </div>
      )}
    </div>
  )
}
