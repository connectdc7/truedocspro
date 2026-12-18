import { useMemo, useState } from 'react'
import { dayKey, fmtTime, fmtDayLong } from '../lib/ron'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const pad = (n) => String(n).padStart(2, '0')

// Month calendar + time slots for the online notary. Days and times are Eastern.
// Open days are clickable; days that are fully booked are greyed out and say "Full";
// booked times within a day show as greyed "Filled".
export default function BookingCalendar({ open = [], filled = [], day, onDay, slot, onSlot }) {
  const { openBy, filledBy, keys } = useMemo(() => {
    const o = new Map()
    const f = new Map()
    for (const iso of open) { const k = dayKey(iso); if (!o.has(k)) o.set(k, []); o.get(k).push(iso) }
    for (const iso of filled) { const k = dayKey(iso); if (!f.has(k)) f.set(k, []); f.get(k).push(iso) }
    return { openBy: o, filledBy: f, keys: [...new Set([...o.keys(), ...f.keys()])].sort() }
  }, [open, filled])

  const today = dayKey(new Date().toISOString())
  const first = (keys[0] || today).slice(0, 7)
  const last = (keys[keys.length - 1] || today).slice(0, 7)
  const startMonth = (day || keys.find((k) => openBy.has(k)) || first).slice(0, 7)
  const [month, setMonth] = useState(startMonth)

  const [y, m] = month.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay()
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)].map((k) => (k && k < today ? null : k))
  // Past days are hidden, and so are leading weeks that are entirely in the past.
  while (cells.length >= 7 && cells.slice(0, 7).every((c) => !c)) cells.splice(0, 7)
  const shift = (d) => {
    const dt = new Date(Date.UTC(y, m - 1 + d, 1))
    setMonth(`${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}`)
  }

  const dayOpen = day ? openBy.get(day) || [] : []
  const dayFilled = day ? filledBy.get(day) || [] : []
  const times = [...dayOpen.map((iso) => ({ iso, taken: false })), ...dayFilled.map((iso) => ({ iso, taken: true }))].sort((a, b) => a.iso.localeCompare(b.iso))

  return (
    <div>
      <div className="mt-3 rounded-xl border border-[var(--line)] bg-white/60 p-4">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => shift(-1)} disabled={month <= first} aria-label="Previous month" className="rounded-full px-3 py-1 text-lg text-[var(--ink)] hover:bg-[var(--line)]/50 disabled:opacity-30">‹</button>
          <p className="font-display text-base font-semibold text-[var(--ink)]">{MONTHS[m - 1]} {y}</p>
          <button type="button" onClick={() => shift(1)} disabled={month >= last} aria-label="Next month" className="rounded-full px-3 py-1 text-lg text-[var(--ink)] hover:bg-[var(--line)]/50 disabled:opacity-30">›</button>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1 text-center">
          {DOW.map((d) => <p key={d} className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{d}</p>)}
          {cells.map((k, i) => {
            if (!k) return <span key={`b${i}`} />
            const n = Number(k.slice(8))
            const hasOpen = openBy.has(k)
            const isFull = !hasOpen && filledBy.has(k)
            const selected = day === k
            if (hasOpen) {
              return (
                <button key={k} type="button" onClick={() => { onDay(k); onSlot('') }} aria-pressed={selected}
                  className={`flex h-12 flex-col items-center justify-center rounded-lg border text-sm transition-colors ${selected ? 'border-[var(--navy)] bg-[var(--navy)] text-white' : 'border-[var(--navy)]/30 bg-white text-[var(--ink)] hover:border-[var(--wax)]'}`}>
                  <span className="font-medium">{n}</span>
                </button>
              )
            }
            return (
              <span key={k} aria-disabled="true" title={isFull ? 'Fully booked' : 'Unavailable'}
                className="flex h-12 flex-col items-center justify-center rounded-lg bg-[var(--line)]/30 text-sm text-[var(--slate)]/60">
                <span>{n}</span>
                {isFull && <span className="font-mono text-[9px] uppercase tracking-wide">Full</span>}
              </span>
            )
          })}
        </div>
        <p className="mt-3 flex flex-wrap gap-4 text-[11px] text-[var(--slate)]">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-[var(--navy)]/40 bg-white" /> Available</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-[var(--line)]/60" /> Full or unavailable</span>
        </p>
      </div>

      {day ? (
        <div className="mt-4">
          <p className="text-sm font-medium text-[var(--ink)]">{fmtDayLong(`${day}T12:00:00-05:00`)} — pick a time</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {times.map(({ iso, taken }) =>
              taken ? (
                <span key={iso} aria-disabled="true" className="rounded-lg border border-[var(--line)] bg-[var(--line)]/30 px-3.5 py-2 text-sm text-[var(--slate)]/60">
                  <span className="line-through">{fmtTime(iso)}</span> <span className="font-mono text-[10px] uppercase">Filled</span>
                </span>
              ) : (
                <button key={iso} type="button" onClick={() => onSlot(iso)} aria-pressed={slot === iso}
                  className={`rounded-lg border px-3.5 py-2 text-sm transition-colors ${slot === iso ? 'border-[var(--wax)] bg-[var(--wax)] text-white' : 'border-[var(--line)] bg-white/70 text-[var(--ink)] hover:border-[var(--wax)]'}`}>
                  {fmtTime(iso)}
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm text-[var(--slate)]">Choose a date to see available times.</p>
      )}
    </div>
  )
}
