import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const money = (c) => `$${(c / 100).toFixed(2).replace(/\.00$/, '')}`

// Lets a courier or notary connect their own Stripe account (Stripe collects and holds the
// identity and bank details) so customers pay them directly for each job.
export default function PayoutsCard({ role = 'courier', onState }) {
  const [state, setState] = useState(null) // { connected, ready, details_submitted, fee_cents }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    const { data, error: e } = await supabase.functions.invoke('connect', { body: { action: 'status' } })
    if (e || data?.error) setError(data?.error || 'Could not check your Stripe status.')
    else { setError(''); setState(data); onState?.(data) }
  }, [onState])
  useEffect(() => { refresh() }, [refresh])

  async function go(action) {
    setBusy(true)
    setError('')
    const { data, error: e } = await supabase.functions.invoke('connect', { body: { action } })
    setBusy(false)
    if (e || data?.error || !data?.url) return setError(data?.error || 'Something went wrong. Please try again.')
    window.location.href = data.url
  }

  const fee = state?.fee_cents ?? 500
  const what = role === 'courier' ? 'courier job' : 'online notary session'
  const status = !state ? 'Checking…' : state.ready ? 'Taking payments' : state.connected ? 'Setup not finished' : 'Not set up'

  return (
    <div className="rounded-2xl border border-[var(--wax)]/40 bg-white/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--wax)]">Get paid directly</p>
        <span className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wide ${state?.ready ? 'bg-[var(--complete)] text-white' : 'bg-[var(--navy)] text-[var(--parchment)]'}`}>{status}</span>
      </div>
      <p className="mt-2 text-sm text-[var(--ink)]">
        {state?.ready
          ? `Customers pay you directly through your own Stripe account for each ${what}. True Doc Pros keeps a flat ${money(fee)} platform fee per job, taken automatically at payment. Stripe sends the rest to your bank on your Stripe payout schedule.`
          : `Connect your own Stripe account so customers pay you directly for each ${what}. True Doc Pros keeps only a flat ${money(fee)} platform fee per job. You won’t be matched with new jobs until setup is finished.`}
      </p>
      <p className="mt-1 text-xs text-[var(--slate)]">
        You enter your identity and bank details on Stripe’s secure page. True Doc Pros never sees or stores your bank account number. You are an independent business: your customer payments, Stripe fees, refunds and taxes are yours.
      </p>
      {error && <p className="mt-2 text-sm text-[var(--wax)]">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {!state?.ready && (
          <button type="button" disabled={busy || !state} onClick={() => go('onboard')} className="rounded-full bg-[var(--wax)] px-5 py-2 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
            {busy ? 'Opening Stripe…' : state?.connected ? 'Finish Stripe setup' : 'Set up my Stripe account'}
          </button>
        )}
        {state?.connected && state?.details_submitted && (
          <button type="button" disabled={busy} onClick={() => go('dashboard')} className="rounded-full border border-[var(--navy)] px-5 py-2 text-sm font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-white disabled:opacity-50">
            Open my Stripe dashboard
          </button>
        )}
        <button type="button" onClick={refresh} className="text-xs text-[var(--wax)] underline">Refresh status</button>
      </div>
    </div>
  )
}
