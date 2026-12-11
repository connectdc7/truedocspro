import { useState } from 'react'

const PRESETS = [0, 300, 500, 1000]
const usd = (c) => `$${(c / 100).toFixed(2).replace(/\.00$/, '')}`

// Tip chips: No tip / $3 / $5 / $10 / Other. value and onChange are in cents.
export default function TipPicker({ value, onChange, min = 0, max = 10000 }) {
  const [custom, setCustom] = useState(false)
  const [text, setText] = useState('')
  const chip = (on) => `rounded-full border px-4 py-2 text-sm ${on ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] bg-white/60 text-[var(--ink)] hover:border-[var(--navy)]/50'}`
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tip amount">
        {PRESETS.filter((c) => c >= min).map((c) => (
          <button key={c} type="button" role="radio" aria-checked={!custom && value === c} onClick={() => { setCustom(false); onChange(c) }} className={chip(!custom && value === c)}>
            {c === 0 ? 'No tip' : usd(c)}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={custom} onClick={() => setCustom(true)} className={chip(custom)}>Other</button>
      </div>
      {custom && (
        <div className="mt-2 flex items-center gap-2 text-sm text-[var(--ink)]">
          <span>$</span>
          <input
            inputMode="decimal" autoFocus value={text} placeholder="0.00"
            onChange={(e) => {
              const t = e.target.value.replace(/[^0-9.]/g, '')
              setText(t)
              const c = Math.round(parseFloat(t || '0') * 100)
              onChange(Number.isFinite(c) ? Math.min(max, Math.max(0, c)) : 0)
            }}
            className="w-28 rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]"
          />
          <span className="text-xs text-[var(--slate)]">up to {usd(max)}</span>
        </div>
      )}
    </div>
  )
}
