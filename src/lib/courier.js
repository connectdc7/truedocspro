export const JOB_TYPES = {
  pickup: 'Pick up from client',
  dropoff_sos: 'Drop off at Secretary of State',
  dropoff_state_dept: 'Drop off at State Department',
  dropoff_embassy: 'Drop off at embassy / consulate',
  delivery: 'Deliver to client',
  return: 'Return to client',
  courier_run: 'Courier run (pickup → drop-off)',
}

export const STATUS_LABELS = {
  offered: 'New offer',
  declined: 'Declined',
  assigned: 'Assigned',
  en_route: 'On the way',
  picked_up: 'Documents in hand',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

// What the courier taps next, per current status
export function nextStep(job) {
  if (job.status === 'assigned') return { status: 'en_route', label: 'Start — I’m on my way' }
  if (job.job_type === 'courier_run') {
    if (job.status === 'en_route') return { status: 'picked_up', label: 'I picked up the package' }
    if (job.status === 'picked_up') return { status: 'completed', label: 'Delivered — complete', needsProof: true }
  }
  if (job.status === 'en_route') {
    return {
      status: 'picked_up',
      label: job.job_type === 'pickup' ? 'I picked up the documents' : 'I have the documents',
    }
  }
  if (job.status === 'picked_up') {
    return {
      status: 'completed',
      label: job.job_type === 'pickup' ? 'Handed off — complete' : 'Handed over — complete',
      needsProof: true,
    }
  }
  return null
}

export function eventLabel(e) {
  return e === 'note' ? 'Note' : STATUS_LABELS[e] || e
}

export const fmt = (d) =>
  d ? new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''

export const usd = (cents) => `$${(Number(cents || 0) / 100).toFixed(2)}`

// ---- Scheduling ----
export const PICKUP_WINDOWS = [
  { value: 'asap', label: 'As soon as possible', start: 0 },
  { value: '09:00-11:00', label: '9–11 am', start: 9 },
  { value: '11:00-13:00', label: '11 am–1 pm', start: 11 },
  { value: '13:00-15:00', label: '1–3 pm', start: 13 },
  { value: '15:00-17:00', label: '3–5 pm', start: 15 },
]
export const MAX_DAYS_AHEAD = 30

const windowLabel = (v) => PICKUP_WINDOWS.find((w) => w.value === v)?.label || ''

// Current date/hour in Washington, DC (the service area), regardless of the visitor's timezone
export function easternNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (t) => parts.find((p) => p.type === t).value
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: parseInt(get('hour'), 10) }
}

export function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Windows a customer may pick for a given date (mirrors the server's rules)
export function windowsFor(dateStr) {
  const now = easternNow()
  if (dateStr === now.date) {
    return PICKUP_WINDOWS.filter((w) => (w.value === 'asap' ? now.hour < 16 : w.start >= now.hour + 1))
  }
  return PICKUP_WINDOWS.filter((w) => w.value !== 'asap')
}

export function fmtDay(dateStr) {
  return new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function fmtPickup(date, window) {
  if (!date) return ''
  const label = windowLabel(window)
  return label ? `${fmtDay(date)}, ${label}` : fmtDay(date)
}

// ---- Maps ----
export const mapsUrl = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
export const routeUrl = (from, to, stops = []) =>
  `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}&travelmode=driving` +
  (stops.length ? `&waypoints=${stops.map(encodeURIComponent).join('%7C')}` : '')
