import { useEffect, useState } from 'react'
import StaffShell from '../components/StaffShell'
import useDocumentHead from '../lib/useDocumentHead'
import { supabase } from '../lib/supabaseClient'

const usd = (c) => `$${((c || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
const SERVICE = { notary: 'Notary', apostille: 'Apostille', embassy: 'Embassy legalization' }

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-5">
      <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">{label}</p>
      <p className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">{value}</p>
      {hint && <p className="mt-1 text-xs text-[var(--slate)]">{hint}</p>}
    </div>
  )
}

export default function StaffAnalytics() {
  useDocumentHead({ title: 'Reports', description: 'Reports', path: '/staff/reports', noindex: true })
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [sources, setSources] = useState([])

  useEffect(() => {
    supabase.from('orders').select('heard_from').not('heard_from', 'is', null).eq('payment_status', 'paid').limit(2000).then(({ data }) => {
      const m = new Map()
      for (const r of data ?? []) { const k = String(r.heard_from).startsWith('Other:') ? 'Other' : r.heard_from; m.set(k, (m.get(k) || 0) + 1) }
      setSources([...m.entries()].sort((a, b) => b[1] - a[1]))
    })
    supabase.rpc('admin_stats').then(({ data, error: e }) => {
      if (e) setError(e.message); else setD(data)
    })
  }, [])

  const weeks = d?.weeks ?? []
  const totals = weeks.map((w) => w.doc_cents + w.courier_cents + w.notary_cents)
  const max = Math.max(1, ...totals)
  const last4 = totals.slice(-4).reduce((a, b) => a + b, 0)
  const prev4 = totals.slice(-8, -4).reduce((a, b) => a + b, 0)
  const trend = prev4 > 0 ? Math.round(((last4 - prev4) / prev4) * 100) : null
  const orders12 = weeks.reduce((a, w) => a + w.paid, 0)

  return (
    <StaffShell>
      <section className="mx-auto max-w-6xl px-6 py-10">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Admin</p>
        <h1 className="font-display mt-1 text-3xl font-semibold text-[var(--ink)]">Reports</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--slate)]">Money received by week from card payments across documents, courier and online notary, minus refunds on documents. Recorded cash and check payments count under documents.</p>

        {error && <p className="mt-6 text-sm text-[var(--wax)]">{error}</p>}
        {!d && !error && <p className="mt-6 font-mono text-sm text-[var(--slate)]">Loading…</p>}

        {d && (
          <>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Last 4 weeks" value={usd(last4)} hint={trend === null ? 'Not enough earlier data to compare' : `${trend >= 0 ? '+' : ''}${trend}% vs the 4 weeks before`} />
              <Stat label="Paid document orders" value={orders12} hint="Last 12 weeks" />
              <Stat label="Average turnaround" value={d.turnaround_days == null ? '—' : `${d.turnaround_days} days`} hint="Submitted to ready, last 90 days" />
              <Stat label="Unpaid, last 14 days" value={d.unpaid_open} hint="Started an order, not paid" />
            </div>

            <div className="mt-8 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">How paying customers heard about us</p>
              {sources.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--slate)]">No answers yet. The question is on the order form and fills in as customers pay.</p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {sources.map(([k, n]) => (
                    <li key={k} className="flex items-center gap-3 text-sm">
                      <span className="w-56 shrink-0 text-[var(--ink)]">{k}</span>
                      <span className="h-2 flex-1 rounded-full bg-[var(--line)]"><span className="block h-2 rounded-full bg-[var(--navy)]" style={{ width: `${Math.round((n / sources[0][1]) * 100)}%` }} /></span>
                      <span className="w-8 text-right font-mono text-xs text-[var(--slate)]">{n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-8 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Money received per week</p>
              <div className="mt-5 flex h-48 items-end gap-2" role="img" aria-label="Weekly revenue for the last 12 weeks">
                {weeks.map((w, i) => {
                  const t = totals[i]
                  const h = (n) => `${(n / max) * 100}%`
                  return (
                    <div key={w.week} className="group flex h-full min-w-0 flex-1 flex-col justify-end" title={`Week of ${w.week}: ${usd(t)}`}>
                      <div className="flex w-full flex-col justify-end overflow-hidden rounded-t" style={{ height: h(t) }}>
                        <div style={{ height: t ? `${(w.notary_cents / t) * 100}%` : 0 }} className="bg-[var(--brass)]" />
                        <div style={{ height: t ? `${(w.courier_cents / t) * 100}%` : 0 }} className="bg-[var(--wax)]" />
                        <div style={{ height: t ? `${(w.doc_cents / t) * 100}%` : 0 }} className="bg-[var(--navy)]" />
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="mt-2 flex gap-2">
                {weeks.map((w) => <span key={w.week} className="min-w-0 flex-1 truncate text-center font-mono text-[10px] text-[var(--slate)]">{w.week.slice(5)}</span>)}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-[var(--slate)]">
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[var(--navy)]" />Documents</span>
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[var(--wax)]" />Courier</span>
                <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-[var(--brass)]" />Online notary</span>
              </div>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Document orders by service, last 90 days</p>
                {d.by_service.length === 0 ? <p className="mt-3 text-sm text-[var(--slate)]">No paid orders yet.</p> : (
                  <table className="mt-3 w-full text-sm"><tbody>
                    {d.by_service.map((s) => (
                      <tr key={s.service} className="border-t border-[var(--line)]"><td className="py-2">{SERVICE[s.service] || s.service}</td><td className="py-2 text-right font-mono text-xs">{s.orders} orders</td><td className="py-2 text-right">{usd(s.cents)}</td></tr>
                    ))}
                  </tbody></table>
                )}
              </div>
              <div className="rounded-2xl border border-[var(--line)] bg-white/40 p-6">
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Top destination countries, last 90 days</p>
                {d.top_countries.length === 0 ? <p className="mt-3 text-sm text-[var(--slate)]">No paid orders yet.</p> : (
                  <table className="mt-3 w-full text-sm"><tbody>
                    {d.top_countries.map((c) => (
                      <tr key={c.country} className="border-t border-[var(--line)]"><td className="py-2">{c.country}</td><td className="py-2 text-right font-mono text-xs">{c.orders} orders</td></tr>
                    ))}
                  </tbody></table>
                )}
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
              <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Refunds and promo codes</p>
              <p className="mt-3 text-sm text-[var(--ink)]">Refunded in the last 90 days: <strong>{usd(d.refunded_cents_90d)}</strong>. Discounts given in the last 90 days: <strong>{usd(d.discount_cents_90d)}</strong>.</p>
              {d.promo_uses.length > 0 && (
                <table className="mt-3 w-full text-sm"><tbody>
                  {d.promo_uses.map((p) => (
                    <tr key={p.code} className="border-t border-[var(--line)]"><td className="py-2 font-mono text-xs">{p.code}</td><td className="py-2 text-right">{p.uses} uses</td><td className="py-2 text-right">{usd(p.discount_cents)} off</td></tr>
                  ))}
                </tbody></table>
              )}
            </div>
          </>
        )}
      </section>
    </StaffShell>
  )
}
