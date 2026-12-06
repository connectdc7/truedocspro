import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { usd } from '../lib/courier'

// Editable shared rate card. Shown to couriers (in their portal) and admins.
export default function CourierRates() {
  const [open, setOpen] = useState(false)
  const [rates, setRates] = useState(null)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    supabase.rpc('courier_get_rates').then(({ data, error }) => {
      if (error) return setMsg({ ok: false, text: error.message })
      const r = data?.[0]
      if (!r) return
      setRates(r)
      setForm({
        base: (r.base_fee_cents / 100).toFixed(2),
        per_mile: (r.per_mile_cents / 100).toFixed(2),
        rush: (r.rush_fee_cents / 100).toFixed(2),
        min: (r.min_fee_cents / 100).toFixed(2),
        max_miles: String(r.max_miles),
      })
    })
  }, [])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const cents = (v) => Math.round(parseFloat(v || '0') * 100)

  async function save(e) {
    e.preventDefault()
    setSaving(true)
    setMsg(null)
    const { error } = await supabase.rpc('courier_update_rates', {
      p_base: cents(form.base),
      p_per_mile: cents(form.per_mile),
      p_rush: cents(form.rush),
      p_min: cents(form.min),
      p_max_miles: parseFloat(form.max_miles),
    })
    setSaving(false)
    if (error) return setMsg({ ok: false, text: error.message })
    setRates({
      base_fee_cents: cents(form.base), per_mile_cents: cents(form.per_mile), rush_fee_cents: cents(form.rush),
      min_fee_cents: cents(form.min), max_miles: parseFloat(form.max_miles),
    })
    setMsg({ ok: true, text: 'Rates saved. New quotes use them right away.' })
  }

  if (!rates || !form) return null
  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
  const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'
  const example = Math.max(rates.base_fee_cents + Math.round(10 * rates.per_mile_cents), rates.min_fee_cents)

  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-3 text-left">
        <span>
          <span className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Courier rates</span>
          <span className="mt-1 block text-sm text-[var(--ink)]">
            {usd(rates.base_fee_cents)} base + {usd(rates.per_mile_cents)}/mile · min {usd(rates.min_fee_cents)} · rush +{usd(rates.rush_fee_cents)}
          </span>
        </span>
        <span className="text-xs text-[var(--wax)] underline">{open ? 'Close' : 'Edit rates'}</span>
      </button>
      {open && (
        <form onSubmit={save} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><label className={lab}>Base fee ($)</label><input type="number" step="0.01" min="0" required value={form.base} onChange={set('base')} className={input} /></div>
          <div><label className={lab}>Per mile ($)</label><input type="number" step="0.01" min="0" required value={form.per_mile} onChange={set('per_mile')} className={input} /></div>
          <div><label className={lab}>Minimum charge ($)</label><input type="number" step="0.01" min="0" required value={form.min} onChange={set('min')} className={input} /></div>
          <div><label className={lab}>Rush surcharge ($)</label><input type="number" step="0.01" min="0" required value={form.rush} onChange={set('rush')} className={input} /></div>
          <div><label className={lab}>Max trip distance (miles)</label><input type="number" step="1" min="1" max="200" required value={form.max_miles} onChange={set('max_miles')} className={input} /></div>
          <div className="flex items-end">
            <p className="text-xs text-[var(--slate)]">Example: a 10-mile trip currently quotes {usd(example)}.</p>
          </div>
          <div className="sm:col-span-2 flex items-center gap-3">
            <button type="submit" disabled={saving} className="rounded-full bg-[var(--wax)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
              {saving ? 'Saving…' : 'Save rates'}
            </button>
            {msg && <span className={`text-sm ${msg.ok ? 'text-[var(--brass)]' : 'text-[var(--wax)]'}`}>{msg.text}</span>}
          </div>
        </form>
      )}
      {!open && msg && <p className="mt-2 text-sm text-[var(--wax)]">{msg.text}</p>}
    </div>
  )
}
