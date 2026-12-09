import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { usdExact, fmtWhen, fmtDayLong, dayKey, STATUS_TEXT } from '../../lib/ron'

function RequestCard({ r, onChanged }) {
  const [open, setOpen] = useState(r.status === 'booked' && new Date(r.slot_start) > new Date())
  const [notes, setNotes] = useState(r.notary_notes || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [reason, setReason] = useState('')
  const [refund, setRefund] = useState(true)

  async function update(status) {
    setBusy(true)
    setError('')
    const { error: e } = await supabase.rpc('ron_update_request', { p_id: r.id, p_status: status ?? null, p_notes: notes })
    setBusy(false)
    if (e) return setError(e.message)
    if (status === 'completed') supabase.functions.invoke('connect', { body: { action: 'payout', kind: 'ron', id: r.id } }).catch(() => {})
    onChanged()
  }

  async function cancel() {
    setBusy(true)
    setError('')
    const { data, error: e } = await supabase.functions.invoke('ron-cancel', {
      body: { request_id: r.id, reason, refund: r.status === 'pending_payment' ? false : refund },
    })
    let msg = data?.error
    if (!msg && e) { try { msg = (await e.context?.json())?.error } catch { /* ignore */ } msg = msg || e.message }
    setBusy(false)
    if (msg) return setError(msg)
    setConfirming(false)
    onChanged()
  }

  const active = ['booked', 'no_show', 'completed'].includes(r.status)
  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
  return (
    <div className={`rounded-2xl border bg-white/40 p-5 ${r.status === 'booked' ? 'border-[var(--wax)]/50' : 'border-[var(--line)]'}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-start justify-between gap-3 text-left">
        <div>
          <p className="font-medium text-[var(--ink)]">{fmtWhen(r.slot_start)}</p>
          <p className="text-sm text-[var(--ink)]">{r.contact_name} · {r.document_description}</p>
          <p className="font-mono text-[11px] text-[var(--slate)]">{r.signer_count} signer{r.signer_count === 1 ? '' : 's'} · {usdExact(r.amount_cents)}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-[11px] uppercase tracking-wide text-[var(--parchment)]">{STATUS_TEXT[r.status]}</span>
      </button>
      {open && (
        <div className="mt-4 space-y-3 border-t border-[var(--line)] pt-4 text-sm text-[var(--ink)]">
          <p><strong>Contact:</strong> <a className="text-[var(--wax)] underline" href={`mailto:${r.contact_email}`}>{r.contact_email}</a>{r.contact_phone ? <> · <a className="text-[var(--wax)] underline" href={`tel:${r.contact_phone}`}>{r.contact_phone}</a></> : ''}</p>
          {r.notes && <p><strong>Customer notes:</strong> {r.notes}</p>}
          <p className="text-[var(--slate)]">The customer starts the session from their private page at the appointment time. Join your Proof session when they begin.</p>
          {r.cancel_reason && <p className="text-[var(--slate)]">Cancelled: {r.cancel_reason}{r.refunded_at ? ' · refunded' : ''}</p>}
          {active && (
            <div>
              <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Private notes</label>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={input} />
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {r.status === 'booked' && (
              <>
                <button type="button" disabled={busy} onClick={() => update('completed')} className="rounded-full bg-[var(--wax)] px-5 py-2 text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">Mark completed</button>
                <button type="button" disabled={busy} onClick={() => update('no_show')} className="rounded-full border border-[var(--ink)]/25 px-5 py-2 text-xs text-[var(--ink)] hover:border-[var(--wax)] disabled:opacity-50">Mark no-show</button>
              </>
            )}
            {(r.status === 'completed' || r.status === 'no_show') && (
              <button type="button" disabled={busy} onClick={() => update('booked')} className="rounded-full border border-[var(--ink)]/25 px-5 py-2 text-xs text-[var(--ink)] disabled:opacity-50">Reopen</button>
            )}
            {active && <button type="button" disabled={busy} onClick={() => update(null)} className="rounded-full border border-[var(--ink)]/25 px-5 py-2 text-xs text-[var(--ink)] disabled:opacity-50">Save notes</button>}
          </div>
          {['booked', 'no_show', 'pending_payment'].includes(r.status) && !confirming && (
            <button type="button" onClick={() => setConfirming(true)} className="text-xs text-[var(--wax)] underline">{r.status === 'pending_payment' ? 'Cancel request' : 'Cancel and refund…'}</button>
          )}
          {confirming && (
            <div className="space-y-2 rounded-lg border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-3">
              <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Reason (optional)</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className={input} />
              {r.status !== 'pending_payment' && (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} /> Refund {usdExact(r.amount_cents)} to the customer’s card</label>
              )}
              <div className="flex gap-3">
                <button type="button" disabled={busy} onClick={cancel} className="rounded-full bg-[var(--wax)] px-4 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">{busy ? 'Cancelling…' : 'Confirm cancel'}</button>
                <button type="button" onClick={() => setConfirming(false)} className="text-xs underline">Keep it</button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-[var(--wax)]">{error}</p>}
        </div>
      )}
    </div>
  )
}

export default function NotaryRequests() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState(false)

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('ron_requests').select('*').order('slot_start', { ascending: true })
    if (e) setError(e.message)
    else setRows(data || [])
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  const { upcoming, history } = useMemo(() => {
    const now = Date.now() - 2 * 60 * 60 * 1000
    const live = rows.filter((r) => r.status === 'booked' && new Date(r.slot_start).getTime() >= now)
    const needsClose = rows.filter((r) => r.status === 'booked' && new Date(r.slot_start).getTime() < now)
    const rest = rows.filter((r) => !['booked'].includes(r.status) && r.status !== 'expired')
    return {
      upcoming: live,
      needsClose,
      history: [...rest].sort((a, b) => new Date(b.slot_start) - new Date(a.slot_start)),
    }
  }, [rows])
  const needsClose = rows.filter((r) => r.status === 'booked' && new Date(r.slot_start).getTime() < Date.now() - 2 * 60 * 60 * 1000)

  const today = dayKey(new Date().toISOString())
  const todayCount = upcoming.filter((r) => dayKey(r.slot_start) === today).length

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 text-center">
        {[['Upcoming', upcoming.length], ['Today', todayCount], ['Needs closing out', needsClose.length]].map(([label, n]) => (
          <div key={label} className={`rounded-2xl border p-4 ${label === 'Needs closing out' && n > 0 ? 'border-[var(--wax)]/60 bg-[var(--wax)]/5' : 'border-[var(--line)] bg-white/40'}`}>
            <p className="font-display text-3xl font-semibold text-[var(--ink)]">{n}</p>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{label}</p>
          </div>
        ))}
      </div>
      {loading && <p className="font-mono text-sm text-[var(--slate)]">Loading…</p>}
      {error && <p role="alert" className="text-sm text-[var(--wax)]">{error}</p>}

      {needsClose.length > 0 && (
        <>
          <p className="pt-2 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Past sessions to close out</p>
          {needsClose.map((r) => <RequestCard key={r.id} r={r} onChanged={load} />)}
        </>
      )}

      <p className="pt-2 font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Upcoming ({upcoming.length})</p>
      {upcoming.length === 0 && !loading && <p className="text-sm text-[var(--slate)]">No upcoming bookings.</p>}
      {upcoming.map((r) => <RequestCard key={r.id} r={r} onChanged={load} />)}

      {history.length > 0 && (
        <>
          <button type="button" onClick={() => setShowHistory((s) => !s)} className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)] underline">
            {showHistory ? 'Hide' : 'Show'} completed and cancelled ({history.length})
          </button>
          {showHistory && history.map((r) => <RequestCard key={r.id} r={r} onChanged={load} />)}
        </>
      )}
      <p className="text-xs text-[var(--slate)]">All times Eastern. {fmtDayLong(new Date().toISOString())}.</p>
    </div>
  )
}
