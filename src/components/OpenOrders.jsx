import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'

const SERVICE_LABEL = { notary: 'Notary', apostille: 'Apostille', embassy: 'Embassy legalization' }

// Orders nobody owns yet. Agents see a short preview (no client names or files) and take one to open it.
// Taking an order is first come, first served: the database gives it to one person only.
export default function OpenOrders({ onCountChange }) {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [paidOnly, setPaidOnly] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('open_orders')
    if (e) { setError(e.message); setRows([]); return }
    setRows(data ?? [])
    onCountChange?.((data ?? []).length)
  }, [onCountChange])

  useEffect(() => { load() }, [load])

  async function take(id) {
    setBusyId(id); setError('')
    const { error: e } = await supabase.rpc('claim_order', { p_id: id })
    setBusyId(null)
    if (e) { setError(e.message); load(); return }
    navigate(`/staff/orders/${id}`)
  }

  const shown = (rows ?? []).filter((o) => !paidOnly || o.payment_status === 'paid')

  return (
    <section className="mx-auto max-w-6xl px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-[var(--slate)]">
          These orders have no owner yet. Take one and it becomes yours to process. Only you (and admins) will see its details and files.
        </p>
        <label className="flex items-center gap-2 text-sm text-[var(--ink)]">
          <input type="checkbox" checked={paidOnly} onChange={(e) => setPaidOnly(e.target.checked)} /> Paid orders only
        </label>
      </div>
      {error && <p className="mt-3 text-sm text-[var(--wax)]">{error}</p>}
      {rows === null ? (
        <p className="mt-6 text-sm text-[var(--slate)]">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="mt-6 rounded-xl border border-[var(--line)] bg-white/40 p-6 text-sm text-[var(--slate)]">No open orders right now.{paidOnly && rows.length > 0 ? ' Untick “Paid orders only” to see unpaid ones.' : ''}</p>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-xl border border-[var(--line)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/50 font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">
              <tr>
                <th className="px-4 py-3">Order</th><th className="px-4 py-3">Service</th><th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Submitted</th><th className="px-4 py-3">Needed by</th><th className="px-4 py-3">Notes</th><th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const late = o.needed_by_date && new Date(o.needed_by_date + 'T23:59:59').getTime() - Date.now() < 3 * 24 * 3600 * 1000
                return (
                  <tr key={o.id} className="border-t border-[var(--line)] hover:bg-white/40">
                    <td className="px-4 py-3 font-mono text-xs">{o.order_number}</td>
                    <td className="px-4 py-3">{SERVICE_LABEL[o.service] || o.service}</td>
                    <td className="px-4 py-3">{o.destination_country || '—'}</td>
                    <td className="px-4 py-3">{new Date(o.created_at).toLocaleDateString()}</td>
                    <td className={`px-4 py-3 ${late ? 'font-medium text-[var(--wax)]' : ''}`}>{o.needed_by_date ? new Date(o.needed_by_date + 'T12:00:00').toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {o.is_expedited && <span className="rounded-full bg-[var(--brass)]/20 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--brass)]">Expedited</span>}
                        <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] uppercase ${o.payment_status === 'paid' ? 'bg-[var(--complete)]/15 text-[var(--complete)]' : 'bg-[var(--wax)]/15 text-[var(--wax)]'}`}>{o.payment_status === 'paid' ? 'Paid' : 'Unpaid'}</span>
                        {o.mail_in && <span className="rounded-full bg-[var(--navy)]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--navy)]">Mail-in</span>}
                        {o.document_type === 'business' && <span className="rounded-full bg-[var(--navy)]/10 px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--navy)]">Business</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" disabled={busyId === o.id} onClick={() => take(o.id)} className="rounded-full bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--parchment)] transition-colors hover:bg-[var(--wax)] disabled:opacity-50">
                        {busyId === o.id ? 'Taking…' : 'Take this order'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
