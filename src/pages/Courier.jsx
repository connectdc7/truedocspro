import ScrollJump from '../components/ScrollJump'
import PayoutsCard from '../components/PayoutsCard'
import { useEffect, useState, useCallback } from 'react'
import Layout from '../components/Layout'
import SignaturePad from '../components/SignaturePad'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabaseClient'
import CourierRates from '../components/CourierRates'
import { JOB_TYPES, STATUS_LABELS, nextStep, eventLabel, fmt, fmtPickup, mapsUrl as mapsLink, routeUrl, easternNow, addDays, usd } from '../lib/courier'

const etDate = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
const ago = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 1440) return `${Math.round(m / 60)} hr ago`
  return `${Math.round(m / 1440)} d ago`
}
const STATUS_BAR = { offered: 'bg-[var(--wax)]', assigned: 'bg-[var(--navy)]', en_route: 'bg-amber-500', picked_up: 'bg-emerald-600', completed: 'bg-[var(--complete)]' }

function JobCard({ job, userId, onChanged }) {
  const [open, setOpen] = useState(false)
  const [events, setEvents] = useState([])
  const [note, setNote] = useState('')
  const [recipient, setRecipient] = useState('')
  const [photo, setPhoto] = useState(null)
  const [signature, setSignature] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const step = nextStep(job)
  const offered = job.status === 'offered'
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const closed = job.status === 'completed'

  const loadEvents = useCallback(async () => {
    const { data } = await supabase.rpc('courier_job_events', { p_job: job.id })
    setEvents(data || [])
  }, [job.id])

  useEffect(() => {
    if (open) loadEvents()
  }, [open, loadEvents])

  async function upload(blob, kind, ext) {
    const path = `${userId}/${job.id}/${kind}-${Date.now()}.${ext}`
    const { error } = await supabase.storage
      .from('courier-proof')
      .upload(path, blob, { contentType: blob.type || 'image/jpeg' })
    if (error) throw error
    return path
  }

  async function submit(status) {
    if (job.demo) return setError('Preview only. Nothing is saved here.')
    setBusy(true)
    setError('')
    try {
      if (status === 'completed' && !photo && !signature) {
        throw new Error('Add a photo or a signature to complete this job.')
      }
      const photoPath = photo ? await upload(photo, 'photo', 'jpg') : null
      const sigPath = signature ? await upload(signature, 'signature', 'png') : null
      const { error } = await supabase.rpc('courier_update_job', {
        p_job: job.id,
        p_status: status,
        p_note: note.trim() || null,
        p_recipient: recipient.trim() || null,
        p_photo_path: photoPath,
        p_signature_path: sigPath,
      })
      if (error) throw error
      setNote('')
      setRecipient('')
      setPhoto(null)
      setSignature(null)
      await loadEvents()
      if (job.request_id) supabase.functions.invoke('courier-notify', { body: { job_id: job.id } }).catch(() => {})
      onChanged()
    } catch (e) {
      setError(e.message || 'Something went wrong. Try again.')
    }
    setBusy(false)
  }

  async function respond(accept) {
    if (job.demo) return setError('Preview only. Nothing is saved here.')
    setBusy(true)
    setError('')
    const { error } = await supabase.rpc('courier_respond_job', { p_job: job.id, p_accept: accept, p_reason: accept ? null : reason.trim() || null })
    if (error) {
      setBusy(false)
      return setError(error.message)
    }
    supabase.functions.invoke('courier-offer', { body: { job_id: job.id, event: accept ? 'accepted' : 'declined' } }).catch(() => {})
    if (accept && job.request_id) supabase.functions.invoke('courier-notify', { body: { job_id: job.id } }).catch(() => {})
    setBusy(false)
    onChanged()
  }

  async function addNote() {
    if (job.demo) return setError('Preview only. Nothing is saved here.')
    if (!note.trim() && !photo) return
    setBusy(true)
    setError('')
    try {
      const photoPath = photo ? await upload(photo, 'photo', 'jpg') : null
      const { error } = await supabase.rpc('courier_update_job', {
        p_job: job.id,
        p_status: null,
        p_note: note.trim() || null,
        p_photo_path: photoPath,
      })
      if (error) throw error
      setNote('')
      setPhoto(null)
      await loadEvents()
    } catch (e) {
      setError(e.message || 'Could not save the note.')
    }
    setBusy(false)
  }

  const mapsUrl = job.address ? mapsLink(job.address) : null

  return (
    <div className={`relative overflow-hidden rounded-2xl border bg-white/60 p-5 pl-6 shadow-sm ${closed ? 'border-[var(--line)] opacity-75' : 'border-[var(--wax)]/40'}`}>
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${STATUS_BAR[job.status] || 'bg-[var(--line)]'}`} />
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--wax)]">{JOB_TYPES[job.job_type]}</p>
          <p className="font-display mt-1 text-lg font-semibold text-[var(--ink)]">{job.location_name || job.document_name}</p>
          <p className="text-sm text-[var(--slate)]">{job.document_name}</p>
          {job.earn_cents != null && (
            <p className="mt-1 text-sm text-[var(--ink)]">
              You earn <strong>${(job.earn_cents / 100).toFixed(2)}</strong>
              {job.tip_cents > 0 && <> + <strong>${(job.tip_cents / 100).toFixed(2)}</strong> tip</>}
              {job.payout_status === 'direct' && ' · paid to your Stripe account by the customer'}
            </p>
          )}
          {job.pickup_date && <p className="mt-1 text-sm font-medium text-[var(--ink)]">Pickup: {fmtPickup(job.pickup_date, job.pickup_window)}</p>}
          {job.scheduled_for && <p className="mt-1 text-xs text-[var(--slate)]">By {fmt(job.scheduled_for)}</p>}
          {offered && job.created_at && <p className="mt-1 text-xs text-[var(--wax)]">Offered {ago(job.created_at)}</p>}
          {job.address && !open && (
            <p className="mt-2 text-sm text-[var(--ink)]">
              <span className="text-[var(--slate)]">From</span> {job.address}
              {job.dropoff_address && <><br /><span className="text-[var(--slate)]">To</span> {job.dropoff_address}</>}
            </p>
          )}
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wide ${closed ? 'bg-[var(--complete)] text-white' : 'bg-[var(--navy)] text-[var(--parchment)]'}`}>
          {STATUS_LABELS[job.status]}
        </span>
      </button>

      {!open && !closed && (offered || (step && !step.needsProof)) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {offered ? (
            <>
              <button type="button" disabled={busy} onClick={() => respond(true)} className="min-h-11 rounded-full bg-[var(--navy)] px-6 text-sm font-medium text-white hover:bg-[var(--wax)] disabled:opacity-50">{busy ? 'Saving…' : 'Accept'}</button>
              <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-full border border-[var(--navy)] px-5 text-sm font-medium text-[var(--navy)]">Details or decline</button>
            </>
          ) : (
            <button type="button" disabled={busy} onClick={() => submit(step.status)} className="min-h-11 rounded-full bg-[var(--wax)] px-6 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">{busy ? 'Saving…' : step.label}</button>
          )}
          {error && <span className="text-sm text-[var(--wax)]">{error}</span>}
        </div>
      )}
      {!open && !closed && !offered && step?.needsProof && (
        <div className="mt-3">
          <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-full bg-[var(--wax)] px-6 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">Add proof &amp; complete</button>
        </div>
      )}

      {open && (
        <div className="mt-4 space-y-4 border-t border-[var(--line)] pt-4 text-sm text-[var(--ink)]">
          {job.address && job.dropoff_address && !closed && (
            <a
              href={routeUrl(job.address, job.dropoff_address, (job.stops || []).map((x) => x.address))}
              target="_blank"
              rel="noreferrer"
              className="inline-block rounded-full bg-[var(--navy)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)]"
            >
              Directions: full route{(job.stops || []).length > 0 ? ` (${job.stops.length + 2} stops)` : ''}
            </a>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            {job.address && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Address</p>
                <p>{job.address}</p>
                <a href={mapsUrl} target="_blank" rel="noreferrer" className="text-xs text-[var(--wax)] underline">Open in Maps</a>
              </div>
            )}
            {(job.stops || []).map((x, i) => (
              <div key={i}>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Stop {i + 1} (in order)</p>
                <p>{x.address}</p>
                <a href={mapsLink(x.address)} target="_blank" rel="noreferrer" className="text-xs text-[var(--wax)] underline">Open in Maps</a>
              </div>
            ))}
            {job.dropoff_address && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{(job.stops || []).length > 0 ? 'Final drop-off address' : 'Drop-off address'}</p>
                <p>{job.dropoff_address}</p>
                <a href={mapsLink(job.dropoff_address)} target="_blank" rel="noreferrer" className="text-xs text-[var(--wax)] underline">Open in Maps</a>
                {(job.dropoff_contact_name || job.dropoff_contact_phone) && (
                  <p className="mt-1 text-xs">{job.dropoff_contact_name} {job.dropoff_contact_phone && <a href={`tel:${job.dropoff_contact_phone}`} className="text-[var(--wax)] underline">{job.dropoff_contact_phone}</a>}</p>
                )}
              </div>
            )}
            {(job.contact_name || job.contact_phone) && (
              <div>
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Contact there</p>
                <p>{job.contact_name}</p>
                {job.contact_phone && <a href={`tel:${job.contact_phone}`} className="text-[var(--wax)] underline">{job.contact_phone}</a>}
              </div>
            )}
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Client</p>
              <p>{job.client_name || '—'}</p>
              {job.client_phone && <a href={`tel:${job.client_phone}`} className="text-[var(--wax)] underline">{job.client_phone}</a>}
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Document</p>
              <p>
                {job.document_name} · {job.service}
                {job.destination_country ? ` · ${job.destination_country}` : ''}
              </p>
            </div>
          </div>
          {job.instructions && (
            <p className="rounded-lg bg-[var(--wax)]/10 p-3"><strong>Instructions:</strong> {job.instructions}</p>
          )}
          {job.order_notes && <p className="text-[var(--slate)]"><strong>Order notes:</strong> {job.order_notes}</p>}

          {job.request_id && !closed && (
            <p className="text-xs text-[var(--slate)]">
              {job.rush ? 'RUSH job. ' : ''}Notes you log on this job are visible to the customer on their tracking page.
            </p>
          )}
          {!closed && offered && (
            <div className="space-y-3 rounded-xl border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-4">
              <p className="font-medium">Can you take this job?</p>
              {declining ? (
                <>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="Reason (optional)" className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--wax)]" />
                  <div className="flex gap-3">
                    <button type="button" disabled={busy} onClick={() => respond(false)} className="rounded-full bg-[var(--ink)] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Sending…' : 'Confirm decline'}</button>
                    <button type="button" onClick={() => setDeclining(false)} className="text-sm text-[var(--slate)] underline">Back</button>
                  </div>
                </>
              ) : (
                <div className="flex gap-3">
                  <button type="button" disabled={busy} onClick={() => respond(true)} className="rounded-full bg-[var(--navy)] px-6 py-2.5 text-sm font-medium text-white disabled:opacity-50">{busy ? 'Saving…' : 'Accept'}</button>
                  <button type="button" disabled={busy} onClick={() => setDeclining(true)} className="rounded-full border border-[var(--navy)] px-6 py-2.5 text-sm font-medium text-[var(--navy)]">Decline</button>
                </div>
              )}
              {error && <p className="text-[var(--wax)]">{error}</p>}
            </div>
          )}
          {!closed && !offered && (
            <div className="space-y-3 rounded-xl border border-[var(--line)] bg-white/60 p-4">
              {step?.needsProof && (
                <>
                  <div>
                    <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Received by (name)</label>
                    <input value={recipient} onChange={(e) => setRecipient(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--wax)]" />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Signature</p>
                    <SignaturePad onChange={setSignature} />
                  </div>
                </>
              )}
              <div>
                <label className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">
                  Photo {step?.needsProof ? '(photo or signature required)' : '(optional)'}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => setPhoto(e.target.files?.[0] || null)}
                  className="mt-1 block w-full text-sm"
                />
              </div>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Note (optional) — e.g. left with front desk, office closed"
                className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--wax)]"
              />
              {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
              <div className="flex flex-wrap gap-2">
                {step && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submit(step.status)}
                    className="rounded-full bg-[var(--wax)] px-5 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50"
                  >
                    {busy ? 'Saving…' : step.label}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy || (!note.trim() && !photo)}
                  onClick={addNote}
                  className="rounded-full border border-[var(--ink)]/25 px-4 py-3 text-xs font-medium text-[var(--ink)] hover:border-[var(--wax)] disabled:opacity-40"
                >
                  Log note only
                </button>
              </div>
            </div>
          )}

          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">Custody log</p>
            {events.length === 0 && <p className="mt-1 text-xs text-[var(--slate)]">Nothing logged yet.</p>}
            <ul className="mt-2 space-y-2">
              {events.map((e) => (
                <li key={e.id} className="text-xs text-[var(--ink)]">
                  <span className="font-mono text-[var(--slate)]">{fmt(e.created_at)}</span> — <strong>{eventLabel(e.event)}</strong>
                  {e.recipient_name ? ` · received by ${e.recipient_name}` : ''}
                  {e.note ? ` · ${e.note}` : ''}
                  {e.photo_path || e.signature_path ? ' · proof saved' : ''}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

const DEMO_JOBS = (() => {
  const t = easternNow().date
  const iso = (m) => new Date(Date.now() - m * 60000).toISOString()
  return [
    { id: 'demo1', job_type: 'courier_run', status: 'offered', location_name: 'Rush courier run', document_name: 'Sealed envelope, 3 contracts', service: 'courier', address: '1600 K St NW, Washington, DC', dropoff_address: '8000 Westpark Dr, McLean, VA', client_name: 'Sample client', rush: true, pickup_date: t, pickup_window: '11:00-13:00', earn_cents: 4500, tip_cents: 0, created_at: iso(6), stops: [] },
    { id: 'demo2', job_type: 'courier_run', status: 'assigned', location_name: 'Courier run', document_name: 'Signed lease packet', service: 'courier', address: '4800 Hampden Ln, Bethesda, MD', dropoff_address: '1300 Pennsylvania Ave NW, Washington, DC', client_name: 'Sample client', pickup_date: t, pickup_window: '13:00-15:00', earn_cents: 3000, tip_cents: 500, created_at: iso(90), stops: [] },
    { id: 'demo3', job_type: 'courier_run', status: 'picked_up', location_name: 'Courier run', document_name: 'Medical records', service: 'courier', address: '2000 Pennsylvania Ave NW, Washington, DC', dropoff_address: '900 N Glebe Rd, Arlington, VA', client_name: 'Sample client', pickup_date: t, pickup_window: '09:00-11:00', earn_cents: 3500, tip_cents: 0, created_at: iso(240), stops: [] },
    { id: 'demo4', job_type: 'courier_run', status: 'assigned', location_name: 'Courier run', document_name: 'Contract originals', service: 'courier', address: '1 Research Ct, Rockville, MD', dropoff_address: '1100 Wilson Blvd, Arlington, VA', client_name: 'Sample client', pickup_date: addDays(t, 2), pickup_window: '11:00-13:00', earn_cents: 5000, tip_cents: 0, created_at: iso(300), stops: [] },
    { id: 'demo5', job_type: 'courier_run', status: 'completed', location_name: 'Courier run', document_name: 'Legal filing', service: 'courier', address: '500 E St SW, Washington, DC', dropoff_address: '6400 Goldsboro Rd, Bethesda, MD', client_name: 'Sample client', pickup_date: t, pickup_window: '09:00-11:00', earn_cents: 3000, tip_cents: 700, completed_at: iso(120), created_at: iso(500), stops: [] },
  ].map((j) => ({ ...j, demo: true }))
})()

function Stat({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-white/20 bg-white/10 px-4 py-3">
      <p className="font-mono text-[10px] uppercase tracking-widest text-white/70">{label}</p>
      <p className="font-display mt-1 text-2xl font-semibold text-[var(--gold)]">{value}</p>
      {sub && <p className="text-xs text-white/75">{sub}</p>}
    </div>
  )
}

export default function Courier() {
  const { user, profile, isCourier } = useAuth()
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState(null)
  const [available, setAvailable] = useState(true)
  const [availBusy, setAvailBusy] = useState(false)
  const [availErr, setAvailErr] = useState('')
  const [payout, setPayout] = useState(null) // Stripe status from PayoutsCard
  useEffect(() => { if (profile && profile.courier_available === false) setAvailable(false) }, [profile])

  async function toggleAvailable() {
    const next = !available
    setAvailable(next)
    if (!isCourier) return // admin preview: nothing is saved
    setAvailBusy(true)
    setAvailErr('')
    const { error } = await supabase.rpc('set_my_courier_availability', { p_available: next })
    if (error) { setAvailable(!next); setAvailErr('Could not save. Check your connection and try again.') }
    setAvailBusy(false)
  }

  const load = useCallback(async () => {
    if (!isCourier) { setJobs(DEMO_JOBS); setLoading(false); return } // admin preview: sample jobs, nothing is saved
    const { data, error } = await supabase.rpc('courier_my_jobs')
    if (error) setError(error.message)
    else setJobs(data || [])
    setLoading(false)
  }, [isCourier])

  useEffect(() => {
    load()
  }, [load])

  const today = easternNow().date
  const offers = jobs.filter((j) => j.status === 'offered')
  const open = jobs.filter((j) => j.status !== 'completed' && j.status !== 'offered')
  const isUpcoming = (j) => j.pickup_date && j.pickup_date > today && j.status === 'assigned'
  const todayJobs = open.filter((j) => !isUpcoming(j))
  const upcoming = open.filter(isUpcoming)
  const done = jobs.filter((j) => j.status === 'completed')

  // Earnings from completed courier runs (document legs have no per-job pay figure)
  const weekStart = (() => {
    const d = new Date(`${today}T12:00:00Z`)
    const back = (d.getUTCDay() + 6) % 7
    return addDays(today, -back)
  })()
  const sum = (list) => list.reduce((n, j) => n + (j.earn_cents || 0) + (j.tip_cents || 0), 0)
  const doneOn = (fn) => done.filter((j) => j.completed_at && fn(etDate(j.completed_at)))
  const earnToday = sum(doneOn((d) => d === today))
  const earnWeek = sum(doneOn((d) => d >= weekStart))
  const earnMonth = sum(doneOn((d) => d.slice(0, 7) === today.slice(0, 7)))
  const tipsMonth = doneOn((d) => d.slice(0, 7) === today.slice(0, 7)).reduce((n, j) => n + (j.tip_cents || 0), 0)

  const tabs = [
    { id: 'offers', label: 'Offers', n: offers.length, list: offers },
    { id: 'today', label: 'Today', n: todayJobs.length, list: todayJobs },
    { id: 'upcoming', label: 'Upcoming', n: upcoming.length, list: upcoming },
    { id: 'done', label: 'Completed', n: done.length, list: done },
    { id: 'settings', label: 'Settings', n: 0, list: [] },
  ]
  const current = tab || (offers.length ? 'offers' : todayJobs.length ? 'today' : upcoming.length ? 'upcoming' : 'today')
  const shown = tabs.find((t) => t.id === current)

  // One route for today's open jobs, in the order of their pickup windows
  const routeStops = []
  todayJobs
    .filter((j) => j.address)
    .sort((a, b) => String(a.pickup_window || '').localeCompare(String(b.pickup_window || '')))
    .forEach((j) => {
      ;[j.address, ...(j.stops || []).map((x) => x.address), j.dropoff_address].filter(Boolean).forEach((addr) => {
        if (routeStops[routeStops.length - 1] !== addr) routeStops.push(addr)
      })
    })
  const dayRoute = routeStops.length >= 2 ? routeStops.slice(0, 10) : null

  const first = profile?.full_name ? profile.full_name.split(' ')[0] : ''

  return (
    <Layout>
      <ScrollJump />
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6] px-6 py-8 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/10" />
        <div className="relative mx-auto max-w-5xl">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--gold)]">Courier</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[var(--gold)]">{first ? `Hi, ${first}` : 'Your jobs'}</h1>
          <p className="mt-1 text-sm text-white/85">
            {offers.length > 0 ? `${offers.length} new ${offers.length === 1 ? 'offer is' : 'offers are'} waiting. ` : ''}
            {todayJobs.length} {todayJobs.length === 1 ? 'job' : 'jobs'} on your list today. Every step you tap is logged with a timestamp, and a photo or signature is required to complete a handoff.
          </p>
          <div className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${available ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'}`}>
            <div>
              <p className="text-sm font-semibold text-[var(--ink)]">{available ? 'You’re available for new jobs' : 'You’re off — no new jobs'}</p>
              <p className="text-xs text-[var(--slate)]">
                {available ? 'New customer bookings can be assigned to you.' : 'New bookings skip you until you switch back on. Jobs you already have stay on your list.'}
              </p>
              {availErr && <p className="text-xs text-[var(--wax)]">{availErr}</p>}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={available}
              aria-label="Available for new jobs"
              disabled={availBusy}
              onClick={toggleAvailable}
              className={`relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-60 ${available ? 'bg-emerald-600' : 'bg-slate-400'}`}
            >
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${available ? 'left-7' : 'left-1'}`} />
            </button>
          </div>
          {isCourier && payout && (
            <button
              type="button"
              onClick={() => { setTab('settings'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
              className={`mt-3 flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm ${payout.ready ? 'border-[var(--line)] bg-white/70' : 'border-amber-300 bg-amber-50'}`}
            >
              <span>
                <strong>Stripe payouts:</strong>{' '}
                {payout.ready ? 'taking payments' : payout.connected ? 'setup not finished. You won’t get new jobs until it is' : 'not set up. You won’t get new jobs until it is'}
              </span>
              <span className="text-xs font-medium text-[var(--wax)] underline">{payout.ready ? 'Manage' : 'Finish setup'}</span>
            </button>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Earned today" value={usd(earnToday)} />
            <Stat label="This week" value={usd(earnWeek)} />
            <Stat label="This month" value={usd(earnMonth)} sub={tipsMonth > 0 ? `incl. ${usd(tipsMonth)} in tips` : undefined} />
            <Stat label="Open jobs" value={open.length + offers.length} sub={upcoming.length ? `${upcoming.length} upcoming` : undefined} />
          </div>
        </div>
      </section>

      <section className="px-6 py-8"><div className="mx-auto max-w-5xl">
        <div className="min-w-0 space-y-4">
          {!isCourier && (
            <p className="rounded-xl border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-4 text-sm text-[var(--ink)]">
              <strong>Admin preview with sample jobs.</strong> This is what couriers see. The buttons don’t save anything here.
            </p>
          )}
          <div role="tablist" aria-label="Job lists" className="sticky top-0 z-10 -mx-1 flex gap-2 overflow-x-auto bg-[var(--parchment)]/95 px-1 py-2 backdrop-blur">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={current === t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${
                  current === t.id ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]' : 'border-[var(--line)] bg-white/70 text-[var(--ink)] hover:border-[var(--wax)]'
                }`}
              >
                {t.label}
                {t.n > 0 && (
                  <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${t.id === 'offers' && current !== 'offers' ? 'bg-[var(--wax)] text-white' : 'bg-black/10'}`}>{t.n}</span>
                )}
              </button>
            ))}
          </div>

          {current === 'today' && dayRoute && (
            <a
              href={routeUrl(dayRoute[0], dayRoute[dayRoute.length - 1], dayRoute.slice(1, -1))}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-[var(--navy)]/30 bg-[var(--navy)] px-5 py-3 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)]"
            >
              <span>Start today’s route in Maps</span>
              <span className="font-mono text-xs opacity-80">{dayRoute.length} stops →</span>
            </a>
          )}

          {current === 'settings' && !isCourier && (
            <p className="rounded-xl border border-[var(--line)] bg-white/40 p-5 text-sm text-[var(--slate)]">Couriers see their Stripe payout setup here. It isn’t shown in the admin preview.</p>
          )}
          {isCourier && (
            <div className={current === 'settings' ? 'space-y-4' : 'hidden'}>
              <PayoutsCard role="courier" onState={setPayout} />
              <CourierRates />
            </div>
          )}
          {loading && current !== 'settings' && <p className="font-mono text-sm text-[var(--slate)]">Loading…</p>}
          {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
          {!loading && current !== 'settings' && shown.list.length === 0 && (
            <p className="rounded-xl border border-[var(--line)] bg-white/40 p-5 text-sm text-[var(--slate)]">
              {current === 'offers' && 'No new offers right now. When a job is offered to you it appears here and we email you.'}
              {current === 'today' && 'Nothing on your list today. New assignments appear here.'}
              {current === 'upcoming' && 'No upcoming jobs yet.'}
              {current === 'done' && 'Completed jobs will be listed here.'}
            </p>
          )}
          {shown.list.map((j) => <JobCard key={j.id} job={j} userId={user.id} onChanged={load} />)}
        </div>

      </div></section>
    </Layout>
  )
}
