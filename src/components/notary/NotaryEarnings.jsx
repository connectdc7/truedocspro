import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../lib/AuthContext'
import { usdExact, fmtMonth, fmtWhen } from '../../lib/ron'

const input = 'rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'

export default function NotaryEarnings() {
  const { isAdmin } = useAuth()
  const [sum, setSum] = useState(null)
  const [done, setDone] = useState([])
  const [payouts, setPayouts] = useState([])
  const [error, setError] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [paidOn, setPaidOn] = useState(new Date().toLocaleDateString('en-CA'))

  const load = useCallback(async () => {
    const [s, d, p] = await Promise.all([
      supabase.rpc('ron_earnings'),
      supabase.from('ron_requests').select('id,slot_start,contact_name,document_description,notary_fee_cents,service_fee_cents,amount_cents,completed_at').eq('status', 'completed').order('slot_start', { ascending: false }),
      supabase.from('ron_payouts').select('*').order('paid_on', { ascending: false }),
    ])
    const err = s.error || d.error || p.error
    if (err) setError(err.message)
    setSum(Array.isArray(s.data) ? s.data[0] : s.data)
    setDone(d.data || [])
    setPayouts(p.data || [])
  }, [])
  useEffect(() => { load() }, [load])

  const months = useMemo(() => {
    const m = new Map()
    for (const r of done) {
      const k = fmtMonth(r.slot_start)
      const cur = m.get(k) || { count: 0, fees: 0 }
      cur.count += 1
      cur.fees += r.notary_fee_cents || 0
      m.set(k, cur)
    }
    return [...m.entries()]
  }, [done])

  async function addPayout(e) {
    e.preventDefault()
    setError('')
    const cents = Math.round(parseFloat(amount) * 100)
    if (!cents || cents <= 0) return setError('Enter a payout amount.')
    const { error: err } = await supabase.from('ron_payouts').insert({ amount_cents: cents, paid_on: paidOn, note: note || null })
    if (err) return setError(err.message)
    setAmount(''); setNote('')
    load()
  }
  async function removePayout(id) {
    const { error: err } = await supabase.from('ron_payouts').delete().eq('id', id)
    if (err) setError(err.message)
    load()
  }

  function exportCsv() {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = [['Session', 'Customer', 'Document', 'Notary fee', 'Service fee', 'Customer paid']]
    for (const r of done) rows.push([fmtWhen(r.slot_start), r.contact_name, r.document_description, (r.notary_fee_cents / 100).toFixed(2), (r.service_fee_cents / 100).toFixed(2), (r.amount_cents / 100).toFixed(2)])
    const blob = new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'online-notary-earnings.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const stats = sum ? [
    ['Sessions completed', String(sum.completed_count)],
    ['Notary fees earned', usdExact(sum.notary_fees_cents)],
    ['Paid out so far', usdExact(sum.paid_out_cents)],
    ['Balance owed to notary', usdExact(sum.balance_cents)],
  ] : []
  const stripePaid = sum?.stripe_paid_cents ?? 0

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(([l, v], i) => (
          <div key={l} className={`rounded-2xl border p-4 ${i === 3 ? 'border-[var(--wax)]/60 bg-[var(--wax)]/5' : 'border-[var(--line)] bg-white/40'}`}>
            <p className="font-display text-2xl font-semibold text-[var(--ink)]">{v}</p>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{l}</p>
          </div>
        ))}
      </div>
      {stripePaid > 0 && <p className="text-sm text-[var(--ink)]">Sent directly to the notary’s bank through Stripe: <strong>{usdExact(stripePaid)}</strong> (after {usdExact(sum.platform_fees_cents)} in portal fees). These sessions are already settled and are not part of the balance owed.</p>}
      <p className="text-xs text-[var(--slate)]">Earnings count completed sessions only. Sessions paid through the notary’s own Stripe account are paid to them directly by the customer, minus the flat True Doc Pros platform fee. Payouts recorded below are for older sessions paid through True Doc Pros. Stripe processing fees are not subtracted here.</p>

      <section>
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-[var(--ink)]">By month</h3>
          <button type="button" onClick={exportCsv} disabled={!done.length} className="text-xs underline text-[var(--wax)] disabled:opacity-40">Download CSV</button>
        </div>
        <div className="mt-3 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white/40 text-sm">
          {months.length === 0 && <p className="p-4 text-[var(--slate)]">No completed sessions yet.</p>}
          {months.map(([k, v]) => (
            <div key={k} className="flex justify-between px-4 py-3"><span>{k}</span><span>{v.count} session{v.count === 1 ? '' : 's'} · {usdExact(v.fees)}</span></div>
          ))}
        </div>
      </section>

      <section>
        <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Payouts</h3>
        <ul className="mt-3 space-y-2">
          {payouts.length === 0 && <li className="text-sm text-[var(--slate)]">No payouts recorded.</li>}
          {payouts.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-white/40 px-4 py-2 text-sm">
              <span>{new Date(`${p.paid_on}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · {usdExact(p.amount_cents)}{p.note ? ` · ${p.note}` : ''}</span>
              {isAdmin && <button type="button" onClick={() => removePayout(p.id)} className="text-xs text-[var(--wax)] underline">Remove</button>}
            </li>
          ))}
        </ul>
        {isAdmin && (
          <form onSubmit={addPayout} className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-xs text-[var(--slate)]">Amount ($)<input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} mt-1 block w-28`} /></label>
            <label className="text-xs text-[var(--slate)]">Paid on<input type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={`${input} mt-1 block`} /></label>
            <label className="flex-1 text-xs text-[var(--slate)]">Note<input value={note} onChange={(e) => setNote(e.target.value)} className={`${input} mt-1 block w-full`} /></label>
            <button className="rounded-full bg-[var(--wax)] px-5 py-2 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Record payout</button>
          </form>
        )}
        {!isAdmin && <p className="mt-2 text-xs text-[var(--slate)]">True Doc Pros records payouts here when they are sent.</p>}
      </section>
      {error && <p role="alert" className="text-sm text-[var(--wax)]">{error}</p>}
    </div>
  )
}
