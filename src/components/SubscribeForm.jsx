import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Turnstile from './Turnstile'

export default function SubscribeForm({ compact = false }) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('idle') // idle | sending | done | already | error
  const [errorMsg, setErrorMsg] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setStatus('sending')
    setErrorMsg('')
    const { data, error } = await supabase.functions.invoke('subscribe-newsletter', {
      body: { email, captchaToken },
    })

    if (error || data?.error) {
      let msg = data?.error
      if (!msg && error) {
        try { msg = (await error.context?.json())?.error } catch { /* ignore */ }
      }
      setStatus('error')
      setErrorMsg(msg || 'Something went wrong. Please try again.')
      return
    }

    if (data?.status === 'already') {
      // Already on the list — thank them instead of re-welcoming them
      supabase.functions.invoke('subscriber-already-thanks', { body: { email } })
      setStatus('already')
      setEmail('')
      return
    }

    supabase.functions.invoke('subscriber-welcome', { body: { email } })
    setStatus('done')
    setEmail('')
  }

  if (status === 'done') {
    return (
      <p className="font-mono text-sm text-[var(--brass)]">
        You're subscribed — we'll email you when there's a new update.
      </p>
    )
  }

  if (status === 'already') {
    return (
      <p className="font-mono text-sm text-[var(--brass)]">
        You're already a subscriber — thanks for being here! We've sent you an email with our latest posts.
      </p>
    )
  }

  return (
    <div>
    <form onSubmit={handleSubmit} className={compact ? 'flex gap-2' : 'flex flex-col gap-3 sm:flex-row'}>
      <input
        type="email"
        aria-label="Email address"
        required
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="flex-1 rounded-full border border-[var(--line)] bg-white/70 px-4 py-2.5 text-sm outline-none focus:border-[var(--wax)]"
      />
      <button
        type="submit"
        disabled={status === 'sending'}
        className="rounded-full bg-[var(--navy)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] transition-colors disabled:opacity-60 whitespace-nowrap"
      >
        {status === 'sending' ? 'Subscribing…' : 'Subscribe free'}
      </button>
      {status === 'error' && <p className="text-xs text-[var(--wax)]">{errorMsg}</p>}
    </form>
    <Turnstile onVerify={setCaptchaToken} />
    </div>
  )
}
