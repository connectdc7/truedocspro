import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// Promo code box for courier and online notary bookings. It only checks the code;
// the server checks it again and works out the real discount when the booking is paid.
export default function PromoField({ scope, email, value, onChange }) {
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function apply() {
    const code = input.trim()
    if (!code) return
    setBusy(true); setMsg('')
    const { data } = await supabase.functions.invoke('promo-check', { body: { code, scope, email: email || undefined } })
    setBusy(false)
    if (data?.valid) { onChange({ code: data.code, percent_off: data.percent_off, amount_off_cents: data.amount_off_cents }); setInput('') }
    else setMsg(data?.error || 'That promo code is not valid.')
  }

  return (
    <div>
      <label htmlFor={`promo-${scope}`} className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Promo code (optional)</label>
      {value ? (
        <p className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--brass)]/40 bg-[var(--brass)]/10 px-4 py-2.5 text-sm text-[var(--ink)]">
          <span><strong>{value.code}</strong> applied. Your exact discount is shown on the payment page.</span>
          <button type="button" onClick={() => onChange(null)} className="text-xs text-[var(--wax)] underline">Remove</button>
        </p>
      ) : (
        <div className="mt-2 flex gap-2">
          <input
            id={`promo-${scope}`} value={input} onChange={(e) => setInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply() } }}
            placeholder="Enter code" autoCapitalize="characters" autoComplete="off"
            className="w-full rounded-lg border border-[var(--line)] bg-white/60 px-4 py-2.5 text-sm uppercase outline-none focus:border-[var(--wax)]"
          />
          <button type="button" onClick={apply} disabled={busy || !input.trim()} className="whitespace-nowrap rounded-full border border-[var(--ink)]/25 px-5 py-2 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)] disabled:opacity-50">{busy ? 'Checking…' : 'Apply'}</button>
        </div>
      )}
      {msg && <p className="mt-2 text-sm text-[var(--wax)]">{msg}</p>}
    </div>
  )
}
