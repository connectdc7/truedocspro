import { useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { EMBASSY_COUNTRIES } from '../lib/countries'
import { slugify } from '../lib/pricing'

export const POPULAR_COUNTRIES = [
  'Mexico', 'China (Hong Kong SAR)', 'India', 'Brazil', 'Spain', 'Italy',
  'United Kingdom', 'Saudi Arabia', 'Philippines', 'Colombia', 'Germany', 'Japan',
].filter((c) => EMBASSY_COUNTRIES.includes(c))

/**
 * Type-ahead country search that jumps straight to that country's page,
 * with quick links to popular destinations.
 */
export default function CountryFinder({ compact = false, exclude }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const listId = useId()

  const go = (e) => {
    e.preventDefault()
    const q = value.trim().toLowerCase()
    const match = EMBASSY_COUNTRIES.find((c) => c.toLowerCase() === q) ||
      (q.length >= 3 ? EMBASSY_COUNTRIES.find((c) => c.toLowerCase().startsWith(q)) : null)
    if (!match) {
      setError('Pick a country from the list, or browse them all below.')
      return
    }
    setError('')
    navigate(`/countries/${slugify(match)}`)
  }

  const chips = POPULAR_COUNTRIES.filter((c) => c !== exclude).slice(0, compact ? 8 : 12)

  return (
    <div>
      <form onSubmit={go} className="mx-auto flex max-w-xl flex-col gap-3 sm:flex-row" role="search">
        <label htmlFor={`${listId}-in`} className="sr-only">Destination country</label>
        <input
          id={`${listId}-in`}
          list={listId}
          value={value}
          onChange={(e) => { setValue(e.target.value); setError('') }}
          placeholder="Where is your document going?"
          autoComplete="off"
          className="w-full rounded-full border border-[var(--line)] bg-white/90 px-5 py-3.5 text-sm outline-none focus:border-[var(--wax)]"
        />
        <datalist id={listId}>
          {EMBASSY_COUNTRIES.map((c) => <option key={c} value={c} />)}
        </datalist>
        <button
          type="submit"
          className="shrink-0 rounded-full bg-[var(--ink)] px-7 py-3.5 text-sm font-medium text-[var(--parchment)] transition-colors hover:bg-[var(--wax)]"
        >
          See requirements
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-center text-sm text-[var(--wax)]">{error}</p>}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {chips.map((c) => (
          <Link
            key={c}
            to={`/countries/${slugify(c)}`}
            className="rounded-full border border-[var(--line)] bg-white/60 px-3.5 py-1.5 text-sm text-[var(--ink)] transition-colors hover:border-[var(--wax)] hover:text-[var(--wax)]"
          >
            {c}
          </Link>
        ))}
        <Link to="/countries" className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[var(--wax)] underline">
          All countries →
        </Link>
      </div>
    </div>
  )
}
