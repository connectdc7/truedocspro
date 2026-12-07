import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { parseEasyLink } from '../../lib/ron'

const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'
const dollars = (c) => (Number(c || 0) / 100).toFixed(2)
const cents = (d) => Math.round(parseFloat(d || '0') * 100)

export default function NotarySettings() {
  const [s, setS] = useState(null)
  const [p, setP] = useState(null)
  const [fee, setFee] = useState('')
  const [svc, setSvc] = useState('')
  const [snippet, setSnippet] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    (async () => {
      const [a, b] = await Promise.all([supabase.rpc('ron_get_settings'), supabase.rpc('ron_get_profile')])
      if (a.error || b.error) return setError((a.error || b.error).message)
      const st = Array.isArray(a.data) ? a.data[0] : a.data
      const pr = Array.isArray(b.data) ? b.data[0] : b.data
      setS(st); setP(pr)
      setFee(dollars(st.notary_fee_cents)); setSvc(dollars(st.service_fee_cents))
    })()
  }, [])

  if (!s || !p) return <p className="font-mono text-sm text-[var(--slate)]">{error || 'Loading…'}</p>

  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const setPr = (k) => (e) => setP((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  function applySnippet() {
    const { href, api_key, host } = parseEasyLink(snippet)
    if (!api_key) return setError('Could not find data-api-key in that snippet. Paste the whole <a …> code from Proof.')
    setError('')
    setS((x) => ({ ...x, easylink_href: href || x.easylink_href, easylink_api_key: api_key, easylink_host: host || x.easylink_host }))
    setSnippet('')
    setMsg('EasyLink details captured. Press Save to keep them.')
  }

  async function save(e) {
    e.preventDefault()
    setBusy(true); setError(''); setMsg('')
    const r1 = await supabase.rpc('ron_save_settings', {
      p_notary_fee_cents: cents(fee), p_service_fee_cents: cents(svc),
      p_min_notice_minutes: Number(s.min_notice_minutes), p_max_days_ahead: Number(s.max_days_ahead),
      p_slot_minutes: Number(s.slot_minutes), p_accepting: Boolean(s.accepting_bookings),
      p_href: s.easylink_href || '', p_api_key: s.easylink_api_key || '', p_host: s.easylink_host || '',
    })
    if (r1.error) { setBusy(false); return setError(r1.error.message) }
    const r2 = await supabase.rpc('ron_save_profile', {
      p_display_name: p.display_name || '', p_bio: p.bio || '', p_commission_number: p.commission_number || '',
      p_commission_expires: p.commission_expires || null, p_remote_registered: Boolean(p.remote_registered), p_platform: p.platform || 'Proof',
    })
    setBusy(false)
    if (r2.error) return setError(r2.error.message)
    setMsg('Saved.')
  }

  const keyHint = s.easylink_api_key ? `${s.easylink_api_key.slice(0, 8)}…${s.easylink_api_key.slice(-4)}` : 'not set'

  return (
    <form onSubmit={save} className="space-y-8">
      <section className="space-y-4">
        <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Public profile</h3>
        <p className="text-sm text-[var(--slate)]">Shown on the online notary page so customers know who they will meet.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className={lab}>Display name</span><input value={p.display_name || ''} onChange={setPr('display_name')} className={input} /></label>
          <label><span className={lab}>Platform</span><input value={p.platform || ''} onChange={setPr('platform')} className={input} /></label>
          <label><span className={lab}>Maryland commission no.</span><input value={p.commission_number || ''} onChange={setPr('commission_number')} className={input} /></label>
          <label><span className={lab}>Commission expires</span><input type="date" value={p.commission_expires || ''} onChange={setPr('commission_expires')} className={input} /></label>
        </div>
        <label className="block"><span className={lab}>Short bio</span><textarea rows={3} value={p.bio || ''} onChange={setPr('bio')} className={input} /></label>
        <label className="flex items-center gap-2 text-sm text-[var(--ink)]"><input type="checkbox" checked={Boolean(p.remote_registered)} onChange={setPr('remote_registered')} /> I am registered with the Maryland Secretary of State to perform remote online notarizations</label>
      </section>

      <section className="space-y-4">
        <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Pricing and booking rules</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <label><span className={lab}>Notary fee ($)</span><input inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} className={input} /><span className="mt-1 block text-[11px] text-[var(--slate)]">Cap: ${dollars(s.max_notary_fee_cents)} (set by admin)</span></label>
          <label><span className={lab}>Service fee ($)</span><input inputMode="decimal" value={svc} onChange={(e) => setSvc(e.target.value)} className={input} /><span className="mt-1 block text-[11px] text-[var(--slate)]">Added by True Doc Pros</span></label>
          <label><span className={lab}>Session length</span><select value={s.slot_minutes} onChange={set('slot_minutes')} className={input}>{[15, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
          <label><span className={lab}>Minimum notice (minutes)</span><input type="number" min="0" value={s.min_notice_minutes} onChange={set('min_notice_minutes')} className={input} /></label>
          <label><span className={lab}>Book up to (days ahead)</span><input type="number" min="1" max="60" value={s.max_days_ahead} onChange={set('max_days_ahead')} className={input} /></label>
        </div>
        <p className="text-xs text-[var(--slate)]">Customers pay fee + service fee at checkout. Confirm the maximum allowed fee for remote notarizations with the Maryland Secretary of State.</p>
      </section>

      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Proof EasyLink</h3>
        <p className="text-sm text-[var(--slate)]">In Proof, open <em>Request Your Notarizations → Button</em>, copy the code, and paste it here. The key is stored privately and revealed only to a customer who has paid, during their appointment.</p>
        <textarea rows={3} value={snippet} onChange={(e) => setSnippet(e.target.value)} placeholder='<a class="notarize-easy-link" href="https://proof.com" data-api-key="…" data-host="proof.com">…</a>' className={`${input} font-mono text-xs`} />
        <button type="button" onClick={applySnippet} disabled={!snippet.trim()} className="rounded-full border border-[var(--ink)]/25 px-5 py-2 text-sm text-[var(--ink)] disabled:opacity-40">Read code</button>
        <p className="font-mono text-xs text-[var(--slate)]">Current key: {keyHint} · host {s.easylink_host}</p>
        <p className="text-xs text-[var(--slate)]">If the key is ever exposed, create a new link in Proof and paste it here.</p>
      </section>

      <section className="rounded-2xl border border-[var(--wax)]/50 bg-[var(--wax)]/5 p-5">
        <label className="flex items-start gap-3 text-sm text-[var(--ink)]">
          <input type="checkbox" className="mt-1" checked={Boolean(s.accepting_bookings)} onChange={set('accepting_bookings')} />
          <span><strong>Open for bookings.</strong> When on, the public page lets customers pay and book. Needs the EasyLink code, weekly hours, and an unexpired commission.</span>
        </label>
      </section>

      <div className="flex items-center gap-4">
        <button disabled={busy} className="rounded-full bg-[var(--wax)] px-6 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">{busy ? 'Saving…' : 'Save changes'}</button>
        {msg && <span className="text-sm text-[var(--ink)]">{msg}</span>}
      </div>
      {error && <p role="alert" className="text-sm text-[var(--wax)]">{error}</p>}
    </form>
  )
}
