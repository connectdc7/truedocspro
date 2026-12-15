import { Fragment, useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const input = 'rounded-lg border border-[var(--line)] bg-white/60 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'
const SCOPES = [['document', 'Document orders'], ['courier', 'Courier'], ['notary', 'Online notary']]

// Turns the form fields into the values saved on a promo code, or an error message
function build(f) {
  const n = Number(f.amount)
  const out = { note: f.note.trim() || null, applies_to: f.scopes, percent_off: null, amount_off_cents: null, max_customers: null, expires_at: null }
  if (!f.scopes.length) return { error: 'Choose at least one place the code works.' }
  if (f.kind === 'percent') {
    if (!Number.isInteger(n) || n < 1 || n > 99) return { error: 'Percent off must be a whole number from 1 to 99.' }
    out.percent_off = n
  } else {
    if (!(n >= 0.5)) return { error: 'Enter the dollar amount off (at least $0.50).' }
    out.amount_off_cents = Math.round(n * 100)
  }
  if (f.max !== '') {
    const m = Number(f.max)
    if (!Number.isInteger(m) || m < 1) return { error: 'Maximum customers must be a whole number.' }
    out.max_customers = m
  }
  if (f.expires) out.expires_at = new Date(f.expires + 'T23:59:59').toISOString()
  return { values: out }
}

function Fields({ f, set, idp }) {
  const toggle = (k) => set({ ...f, scopes: f.scopes.includes(k) ? f.scopes.filter((x) => x !== k) : [...f.scopes, k] })
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor={`${idp}-kind`} className={lab}>Type of discount</label>
        <select id={`${idp}-kind`} value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value })} className={`${input} block w-full`}>
          <option value="percent">Percent off</option>
          <option value="fixed">Dollars off</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${idp}-amount`} className={lab}>{f.kind === 'percent' ? 'Percent (1–99)' : 'Dollars off'}</label>
        <input id={`${idp}-amount`} value={f.amount} onChange={(e) => set({ ...f, amount: e.target.value })} inputMode="decimal" placeholder={f.kind === 'percent' ? '20' : '10.00'} className={`${input} block w-full`} />
      </div>
      <div>
        <label htmlFor={`${idp}-max`} className={lab}>Max customers (optional)</label>
        <input id={`${idp}-max`} value={f.max} onChange={(e) => set({ ...f, max: e.target.value })} inputMode="numeric" placeholder="e.g. 25" className={`${input} block w-full`} />
      </div>
      <div>
        <label htmlFor={`${idp}-exp`} className={lab}>Last day (optional)</label>
        <input id={`${idp}-exp`} type="date" value={f.expires} onChange={(e) => set({ ...f, expires: e.target.value })} className={`${input} block w-full`} />
      </div>
      <div className="sm:col-span-2">
        <label htmlFor={`${idp}-note`} className={lab}>Note for you (optional)</label>
        <input id={`${idp}-note`} value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} placeholder="Founding clients" className={`${input} block w-full`} />
      </div>
      <fieldset className="sm:col-span-2">
        <legend className={lab}>Works for</legend>
        <div className="mt-1 flex flex-wrap gap-4">
          {SCOPES.map(([k, l]) => (
            <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.scopes.includes(k)} onChange={() => toggle(k)} /> {l}</label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

const blank = { kind: 'percent', amount: '', max: '', expires: '', note: '', scopes: ['document', 'courier', 'notary'] }
const fromRow = (r) => ({
  kind: r.percent_off ? 'percent' : 'fixed',
  amount: r.percent_off ? String(r.percent_off) : (r.amount_off_cents / 100).toFixed(2),
  max: r.max_customers ? String(r.max_customers) : '',
  expires: r.expires_at ? new Date(r.expires_at).toISOString().slice(0, 10) : '',
  note: r.note || '',
  scopes: r.applies_to?.length ? r.applies_to : ['document'],
})

// Admin-only panel: create, change and switch off promo codes.
// Documents: the code comes off our service fee for every document (government, Secretary of State and embassy fees are never discounted).
// Courier and online notary: the discount comes out of OUR platform fee only, so it can never be more than that fee and the courier's or notary's pay never drops.
export default function PromoCodes() {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [uses, setUses] = useState({})
  const [code, setCode] = useState('')
  const [f, setF] = useState(blank)
  const [editing, setEditing] = useState(null) // promo id
  const [ef, setEf] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [{ data: codes }, { data: usage }] = await Promise.all([
      supabase.from('promo_codes').select('*').order('created_at', { ascending: false }),
      supabase.rpc('admin_promo_usage'),
    ])
    setRows(codes ?? [])
    const u = {}
    for (const r of usage ?? []) u[String(r.code).toUpperCase()] = { customers: Number(r.customers), discount: Number(r.discount_cents) }
    setUses(u)
  }, [])

  useEffect(() => { if (open) load() }, [open, load])

  async function create(e) {
    e.preventDefault()
    setError('')
    const c = code.trim().toUpperCase()
    if (!/^[A-Z0-9_-]{3,30}$/.test(c)) return setError('Use 3 to 30 letters, numbers, dashes or underscores, for example FOUNDING20.')
    const b = build(f)
    if (b.error) return setError(b.error)
    setBusy(true)
    const { error: err } = await supabase.from('promo_codes').insert({ code: c, ...b.values })
    setBusy(false)
    if (err) return setError(err.code === '23505' ? 'That code already exists.' : err.message)
    setCode(''); setF(blank)
    load()
  }

  async function saveEdit(r) {
    setError('')
    const b = build(ef)
    if (b.error) return setError(b.error)
    setBusy(true)
    const { error: err } = await supabase.from('promo_codes').update(b.values).eq('id', r.id)
    setBusy(false)
    if (err) return setError(err.message)
    setEditing(null)
    load()
  }

  async function toggle(r) {
    await supabase.from('promo_codes').update({ active: !r.active }).eq('id', r.id)
    load()
  }

  const describe = (r) => (r.percent_off ? `${r.percent_off}% off` : `$${(r.amount_off_cents / 100).toFixed(2)} off`)
  const where = (r) => SCOPES.filter(([k]) => (r.applies_to || ['document']).includes(k)).map(([, l]) => l).join(', ')

  return (
    <section className="mt-6 rounded-xl border border-[var(--line)] bg-white/40">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-4 text-left" aria-expanded={open}>
        <span className="font-display text-lg font-semibold text-[var(--ink)]">Promo codes</span>
        <span className="text-xs text-[var(--slate)]">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="space-y-6 border-t border-[var(--line)] px-5 py-5 text-sm text-[var(--ink)]/85">
          <p className="text-xs text-[var(--slate)]">
            <strong>Document orders:</strong> a code takes money off our service fee for every document. Government, Secretary of State and embassy fees are never discounted.{' '}
            <strong>Courier and online notary:</strong> the discount comes out of our platform fee only, so it is capped at that fee (a courier's or notary's pay and tips are never reduced).
            Each customer, counted by email, can use a code once across everything.
          </p>

          <form onSubmit={create} className="space-y-3">
            <div>
              <label htmlFor="pc-code" className={lab}>New code</label>
              <input id="pc-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="FOUNDING20" className={`${input} block w-full max-w-xs uppercase`} />
            </div>
            <Fields f={f} set={setF} idp="pc" />
            {error && !editing && <p className="text-sm text-[var(--wax)]">{error}</p>}
            <button type="submit" disabled={busy} className="rounded-full bg-[var(--wax)] px-5 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Create code</button>
          </form>

          {rows.length === 0 ? (
            <p className="text-xs text-[var(--slate)]">No promo codes yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">
                    <th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Discount</th><th className="py-2 pr-3">Works for</th><th className="py-2 pr-3">Used by</th><th className="py-2 pr-3">Discounts given</th><th className="py-2 pr-3">Ends</th><th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const u = uses[r.code]
                    const expired = r.expires_at && new Date(r.expires_at).getTime() < Date.now()
                    return (
                      <Fragment key={r.id}>
                        <tr className={`border-t border-[var(--line)] ${r.active ? '' : 'opacity-60'}`}>
                          <td className="py-2 pr-3 font-mono">{r.code}{r.note ? <span className="block font-sans text-xs text-[var(--slate)]">{r.note}</span> : null}</td>
                          <td className="py-2 pr-3">{describe(r)}</td>
                          <td className="py-2 pr-3 text-xs">{where(r)}</td>
                          <td className="py-2 pr-3">{u ? u.customers : 0}{r.max_customers ? ` of ${r.max_customers}` : ''}</td>
                          <td className="py-2 pr-3">${((u?.discount || 0) / 100).toFixed(2)}</td>
                          <td className="py-2 pr-3">{r.expires_at ? new Date(r.expires_at).toLocaleDateString() : 'No end'}{expired ? ' (ended)' : ''}</td>
                          <td className="py-2 text-right whitespace-nowrap">
                            <button type="button" onClick={() => { setEditing(editing === r.id ? null : r.id); setEf(fromRow(r)); setError('') }} className="mr-3 text-xs text-[var(--wax)] underline">{editing === r.id ? 'Cancel' : 'Edit'}</button>
                            <button type="button" onClick={() => toggle(r)} className="text-xs text-[var(--wax)] underline">{r.active ? 'Turn off' : 'Turn on'}</button>
                          </td>
                        </tr>
                        {editing === r.id && (
                          <tr className="border-t border-[var(--line)] bg-white/50">
                            <td colSpan={7} className="space-y-3 px-3 py-4">
                              <p className="text-xs text-[var(--slate)]">Changing a code affects new orders only. Orders already paid keep the discount they got.</p>
                              <Fields f={ef} set={setEf} idp={`ed-${r.id}`} />
                              {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
                              <button type="button" onClick={() => saveEdit(r)} disabled={busy} className="rounded-full bg-[var(--wax)] px-5 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">Save changes</button>
                            </td>
                          </tr>
                        )}
                      </Fragment>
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
