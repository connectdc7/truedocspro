import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const input = 'rounded-lg border border-[var(--line)] bg-white/60 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'

// Admin-only panel: create and switch off promo codes for document orders
// (apostille, legalization, notarization). A code takes a percentage or a fixed amount off our service fee
// for each document. Government, Secretary of State and embassy fees are never discounted.
export default function PromoCodes() {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [uses, setUses] = useState({})
  const [code, setCode] = useState('')
  const [kind, setKind] = useState('percent')
  const [amount, setAmount] = useState('')
  const [maxCustomers, setMaxCustomers] = useState('')
  const [expires, setExpires] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [{ data: codes }, { data: paid }] = await Promise.all([
      supabase.from('promo_codes').select('*').order('created_at', { ascending: false }),
      supabase.from('orders').select('promo_code, user_id, discount_cents').not('promo_code', 'is', null).eq('payment_status', 'paid'),
    ])
    setRows(codes ?? [])
    const u = {}
    for (const o of paid ?? []) {
      const k = String(o.promo_code).toUpperCase()
      u[k] = u[k] || { users: new Set(), discount: 0 }
      u[k].users.add(o.user_id)
      u[k].discount += o.discount_cents || 0
    }
    setUses(u)
  }, [])

  useEffect(() => { if (open) load() }, [open, load])

  async function create(e) {
    e.preventDefault()
    setError('')
    const c = code.trim().toUpperCase()
    if (!/^[A-Z0-9_-]{3,30}$/.test(c)) return setError('Use 3 to 30 letters, numbers, dashes or underscores, for example FOUNDING20.')
    const n = Number(amount)
    const row = { code: c, note: note.trim() || null }
    if (kind === 'percent') {
      if (!Number.isInteger(n) || n < 1 || n > 99) return setError('Percent off must be a whole number from 1 to 99.')
      row.percent_off = n
    } else {
      if (!(n >= 0.5)) return setError('Enter the dollar amount off (at least $0.50).')
      row.amount_off_cents = Math.round(n * 100)
    }
    if (maxCustomers) {
      const m = Number(maxCustomers)
      if (!Number.isInteger(m) || m < 1) return setError('Maximum customers must be a whole number.')
      row.max_customers = m
    }
    if (expires) row.expires_at = new Date(expires + 'T23:59:59').toISOString()
    setBusy(true)
    const { error: err } = await supabase.from('promo_codes').insert(row)
    setBusy(false)
    if (err) return setError(err.code === '23505' ? 'That code already exists.' : err.message)
    setCode(''); setAmount(''); setMaxCustomers(''); setExpires(''); setNote('')
    load()
  }

  async function toggle(r) {
    await supabase.from('promo_codes').update({ active: !r.active }).eq('id', r.id)
    load()
  }

  const describe = (r) => (r.percent_off ? `${r.percent_off}% off` : `$${(r.amount_off_cents / 100).toFixed(2)} off`)

  return (
    <section className="mt-6 rounded-xl border border-[var(--line)] bg-white/40">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-4 text-left" aria-expanded={open}>
        <span className="font-display text-lg font-semibold text-[var(--ink)]">Promo codes</span>
        <span className="text-xs text-[var(--slate)]">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="space-y-6 border-t border-[var(--line)] px-5 py-5 text-sm text-[var(--ink)]/85">
          <p className="text-xs text-[var(--slate)]">
            For document orders (apostille, legalization, notarization). A code takes money off our service fee for every document in the order.
            Government, Secretary of State and embassy fees are never discounted. Each customer can use a code once. Courier and online notary bookings do not take codes.
          </p>

          <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="pc-code" className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Code</label>
              <input id="pc-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="FOUNDING20" className={`${input} block w-full uppercase`} />
            </div>
            <div>
              <label htmlFor="pc-kind" className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Type of discount</label>
              <select id="pc-kind" value={kind} onChange={(e) => setKind(e.target.value)} className={`${input} block w-full`}>
                <option value="percent">Percent off</option>
                <option value="fixed">Dollars off per document</option>
              </select>
            </div>
            <div>
              <label htmlFor="pc-amount" className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{kind === 'percent' ? 'Percent (1–99)' : 'Dollars off'}</label>
              <input id="pc-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={kind === 'percent' ? '20' : '10.00'} className={`${input} block w-full`} />
            </div>
            <div>
              <label htmlFor="pc-max" className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Max customers (optional)</label>
              <input id="pc-max" value={maxCustomers} onChange={(e) => setMaxCustomers(e.target.value)} inputMode="numeric" placeholder="e.g. 20" className={`${input} block w-full`} />
            </div>
            <div>
              <label htmlFor="pc-exp" className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Last day (optional)</label>
              <input id="pc-exp" type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={`${input} block w-full`} />
            </div>
            <div>
              <label htmlFor="pc-note" className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Note for you (optional)</label>
              <input id="pc-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Law firm partners" className={`${input} block w-full`} />
            </div>
            <div className="sm:col-span-2">
              {error && <p className="mb-2 text-sm text-[var(--wax)]">{error}</p>}
              <button type="submit" disabled={busy} className="rounded-full bg-[var(--wax)] px-5 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Create code</button>
            </div>
          </form>

          {rows.length === 0 ? (
            <p className="text-xs text-[var(--slate)]">No promo codes yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">
                    <th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Discount</th><th className="py-2 pr-3">Used by</th><th className="py-2 pr-3">Discounts given</th><th className="py-2 pr-3">Ends</th><th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const u = uses[r.code]
                    const expired = r.expires_at && new Date(r.expires_at).getTime() < Date.now()
                    return (
                      <tr key={r.id} className="border-t border-[var(--line)]">
                        <td className="py-2 pr-3 font-mono">{r.code}{r.note ? <span className="block font-sans text-xs text-[var(--slate)]">{r.note}</span> : null}</td>
                        <td className="py-2 pr-3">{describe(r)}</td>
                        <td className="py-2 pr-3">{u ? u.users.size : 0}{r.max_customers ? ` of ${r.max_customers}` : ''}</td>
                        <td className="py-2 pr-3">${((u?.discount || 0) / 100).toFixed(2)}</td>
                        <td className="py-2 pr-3">{r.expires_at ? new Date(r.expires_at).toLocaleDateString() : 'No end'}{expired ? ' (ended)' : ''}</td>
                        <td className="py-2 text-right">
                          <button type="button" onClick={() => toggle(r)} className="text-xs text-[var(--wax)] underline">{r.active ? 'Turn off' : 'Turn on'}</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
