import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { WEEKDAYS } from '../../lib/ron'

const hhmm = (t) => String(t).slice(0, 5)
const input = 'rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'

export default function NotaryAvailability() {
  const [windows, setWindows] = useState([])
  const [blackouts, setBlackouts] = useState([])
  const [error, setError] = useState('')
  const [day, setDay] = useState(1)
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('17:00')
  const [boDay, setBoDay] = useState('')
  const [boNote, setBoNote] = useState('')

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('ron_availability').select('*').order('day_of_week').order('start_time'),
      supabase.from('ron_blackouts').select('*').gte('day', new Date().toLocaleDateString('en-CA')).order('day'),
    ])
    if (a.error || b.error) setError((a.error || b.error).message)
    setWindows(a.data || [])
    setBlackouts(b.data || [])
  }, [])
  useEffect(() => { load() }, [load])

  async function addWindow(e) {
    e.preventDefault()
    setError('')
    if (end <= start) return setError('End time must be after the start time.')
    const { error: err } = await supabase.from('ron_availability').insert({ day_of_week: day, start_time: start, end_time: end })
    if (err) return setError(err.message)
    load()
  }
  async function removeWindow(id) {
    const { error: err } = await supabase.from('ron_availability').delete().eq('id', id)
    if (err) setError(err.message)
    load()
  }
  async function addBlackout(e) {
    e.preventDefault()
    if (!boDay) return
    setError('')
    const { error: err } = await supabase.from('ron_blackouts').insert({ day: boDay, note: boNote || null })
    if (err) return setError(err.code === '23505' ? 'That day is already blocked.' : err.message)
    setBoDay(''); setBoNote('')
    load()
  }
  async function removeBlackout(id) {
    const { error: err } = await supabase.from('ron_blackouts').delete().eq('id', id)
    if (err) setError(err.message)
    load()
  }

  return (
    <div className="space-y-8">
      <section>
        <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Weekly hours</h3>
        <p className="mt-1 text-sm text-[var(--slate)]">Customers can book only inside these windows (Eastern time). Add several windows per day if you like.</p>
        <div className="mt-4 divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white/40">
          {WEEKDAYS.map((name, i) => {
            const w = windows.filter((x) => x.day_of_week === i)
            return (
              <div key={name} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="w-28 font-medium text-[var(--ink)]">{name}</span>
                <div className="flex flex-1 flex-wrap justify-end gap-2">
                  {w.length === 0 && <span className="text-[var(--slate)]">Unavailable</span>}
                  {w.map((x) => (
                    <span key={x.id} className="inline-flex items-center gap-2 rounded-full bg-[var(--navy)] px-3 py-1 font-mono text-xs text-[var(--parchment)]">
                      {hhmm(x.start_time)}–{hhmm(x.end_time)}
                      <button type="button" aria-label={`Remove ${name} ${hhmm(x.start_time)}`} onClick={() => removeWindow(x.id)} className="opacity-80 hover:opacity-100">×</button>
                    </span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <form onSubmit={addWindow} className="mt-4 flex flex-wrap items-end gap-3">
          <label className="text-xs text-[var(--slate)]">Day<select value={day} onChange={(e) => setDay(Number(e.target.value))} className={`${input} mt-1 block`}>{WEEKDAYS.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label>
          <label className="text-xs text-[var(--slate)]">From<input type="time" value={start} onChange={(e) => setStart(e.target.value)} className={`${input} mt-1 block`} /></label>
          <label className="text-xs text-[var(--slate)]">To<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={`${input} mt-1 block`} /></label>
          <button className="rounded-full bg-[var(--wax)] px-5 py-2 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Add hours</button>
        </form>
      </section>

      <section>
        <h3 className="font-display text-lg font-semibold text-[var(--ink)]">Days off</h3>
        <p className="mt-1 text-sm text-[var(--slate)]">Block a date for vacation or holidays. Existing bookings are not affected.</p>
        <ul className="mt-3 space-y-2">
          {blackouts.length === 0 && <li className="text-sm text-[var(--slate)]">None upcoming.</li>}
          {blackouts.map((b) => (
            <li key={b.id} className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-white/40 px-4 py-2 text-sm">
              <span>{new Date(`${b.day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}{b.note ? ` · ${b.note}` : ''}</span>
              <button type="button" onClick={() => removeBlackout(b.id)} className="text-xs text-[var(--wax)] underline">Remove</button>
            </li>
          ))}
        </ul>
        <form onSubmit={addBlackout} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-xs text-[var(--slate)]">Date<input type="date" value={boDay} min={new Date().toLocaleDateString('en-CA')} onChange={(e) => setBoDay(e.target.value)} className={`${input} mt-1 block`} /></label>
          <label className="flex-1 text-xs text-[var(--slate)]">Note (optional)<input value={boNote} onChange={(e) => setBoNote(e.target.value)} className={`${input} mt-1 block w-full`} /></label>
          <button className="rounded-full border border-[var(--ink)]/25 px-5 py-2 text-sm text-[var(--ink)] hover:border-[var(--wax)]">Block day</button>
        </form>
      </section>
      {error && <p role="alert" className="text-sm text-[var(--wax)]">{error}</p>}
    </div>
  )
}
