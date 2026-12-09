import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const money = (c) => `$${(c / 100).toFixed(2).replace(/\.00$/, '')}`

// Lets a courier or notary connect their own bank account (through Stripe, which
// collects and holds the bank details) so job payments go straight to them.
export default function PayoutsCard({ role = 'courier' }) {
  const [state, setState] = useState(null) // { connected, ready, details_submitted, fee_cents }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    const { data, error: e } = await supabase.functions.invoke('connect', { body: { action: 'status' } })
    if (e || data?.error) setError(data?.error || 'Could not check your payout status.')
    else { setError(''); setState(data) }
  }, [])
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
  const status = !state ? 'Checking…' : state.ready ? 'Payouts active' : state.connected ? 'Setup not finished' : 'Not set up'

  return (
    <div className="rounded-2xl border border-[var(--wax)]/40 bg-white/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--wax)]">Get paid directly</p>
        <span className={`rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wide ${state?.ready ? 'bg-[var(--complete)] text-white' : 'bg-[var(--navy)] text-[var(--parchment)]'}`}>{status}</span>
      </div>
      <p className="mt-2 text-sm text-[var(--ink)]">
        {state?.ready
          ? `Each finished ${what} is sent straight to your bank account, minus a flat ${money(fee)} portal fee per job.`
          : `Add your bank account so each finished ${what} is paid straight to you, minus a flat ${money(fee)} portal fee per job.`}
      </p>
      <p className="mt-1 text-xs text-[var(--slate)]">
        You enter your identity and bank details on Stripe’s secure page. True Doc Pros never sees or stores your bank account number.
        {!state?.ready && ' Jobs you finish before setup is complete are paid as soon as it is.'}
      </p>
      {error && <p className="mt-2 text-sm text-[var(--wax)]">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {!state?.ready && (
          <button type="button" disabled={busy || !state} onClick={() => go('onboard')} className="rounded-full bg-[var(--wax)] px-5 py-2 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
            {busy ? 'Opening Stripe…' : state?.connected ? 'Finish payout setup' : 'Set up payouts'}
          </button>
        )}
        {state?.connected && state?.details_submitted && (
          <button type="button" disabled={busy} onClick={() => go('dashboard')} className="rounded-full border border-[var(--navy)] px-5 py-2 text-sm font-medium text-[var(--navy)] hover:bg-[var(--navy)] hover:text-white disabled:opacity-50">
            View my payouts
          </button>
        )}
        <button type="button" onClick={refresh} className="text-xs text-[var(--wax)] underline">Refresh status</button>
      </div>
    </div>
  )
}
