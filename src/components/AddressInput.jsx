import { useEffect, useId, useRef, useState } from 'react'

// Free address suggestions (Photon, built on OpenStreetMap), limited to DC, Maryland and Virginia.
const BBOX = '-83.70,36.50,-75.00,39.75'
const STATES = {
  'District of Columbia': 'DC', Maryland: 'MD', Virginia: 'VA', 'West Virginia': 'WV', Delaware: 'DE', Pennsylvania: 'PA',
}

function label(p) {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  const first = street || p.name
  const place = p.city || p.locality || p.district || ''
  const state = STATES[p.state] || p.state || ''
  return [first, [place, [state, p.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ')]
    .filter(Boolean).join(', ')
}

export default function AddressInput({ value, onChange, onPlace, className, placeholder, required, label: ariaLabel }) {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const timer = useRef(null)
  const abort = useRef(null)
  const box = useRef(null)
  const listId = useId()

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  function search(text) {
    clearTimeout(timer.current)
    if (text.trim().length < 4) { setItems([]); return }
    timer.current = setTimeout(async () => {
      abort.current?.abort()
      abort.current = new AbortController()
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&limit=6&lang=en&lat=38.9&lon=-77.03&bbox=${BBOX}`
        const res = await fetch(url, { signal: abort.current.signal })
        if (!res.ok) return
        const data = await res.json()
        const seen = new Set()
        const list = (data.features || [])
          .filter((f) => f.properties?.countrycode === 'US' && ['District of Columbia', 'Maryland', 'Virginia'].includes(f.properties?.state))
          .map((f) => ({ text: label(f.properties), lat: f.geometry?.coordinates?.[1], lng: f.geometry?.coordinates?.[0] }))
          .filter((l) => l.text && !seen.has(l.text) && seen.add(l.text))
        setItems(list)
        setActive(-1)
        setOpen(list.length > 0)
      } catch { /* suggestions are optional; typing still works */ }
    }, 350)
  }

  function pick(it) {
    onChange({ target: { value: it.text, type: 'text' } })
    onPlace?.(Number.isFinite(it.lat) && Number.isFinite(it.lng) ? { lat: it.lat, lng: it.lng } : null)
    setOpen(false)
    setItems([])
  }

  function onKey(e) {
    if (!open || items.length === 0) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % items.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a <= 0 ? items.length - 1 : a - 1)) }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(items[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div ref={box} className="relative">
      <input
        required={required}
        value={value}
        onChange={(e) => { onChange(e); onPlace?.(null); search(e.target.value) }}
        onKeyDown={onKey}
        onFocus={() => items.length > 0 && setOpen(true)}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        className={className}
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-[var(--line)] bg-white shadow-lg">
          {items.map((it, i) => (
            <li
              key={it.text}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(it) }}
              className={`cursor-pointer px-3 py-2 text-sm text-[var(--ink)] ${i === active ? 'bg-[var(--parchment-dim)]' : 'hover:bg-[var(--parchment-dim)]'}`}
            >
              {it.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
