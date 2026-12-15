import ScrollJump from '../components/ScrollJump'
import PayoutsCard from '../components/PayoutsCard'
import { useEffect, useState, useCallback } from 'react'
import Layout from '../components/Layout'
import SignaturePad from '../components/SignaturePad'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabaseClient'
import CourierRates from '../components/CourierRates'
import { JOB_TYPES, STATUS_LABELS, nextStep, eventLabel, fmt, fmtPickup, mapsUrl as mapsLink, routeUrl } from '../lib/courier'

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
    <div className={`rounded-2xl border bg-white/40 p-5 ${closed ? 'border-[var(--line)] opacity-75' : 'border-[var(--wax)]/40'}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-start justify-between gap-3 text-left">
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
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 font-mono text-[11px] uppercase tracking-wide ${closed ? 'bg-[var(--complete)] text-white' : 'bg-[var(--navy)] text-[var(--parchment)]'}`}>
          {STATUS_LABELS[job.status]}
        </span>
      </button>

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

export default function Courier() {
  const { user, profile, isCourier } = useAuth()
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!isCourier) { setLoading(false); return } // admin preview: nothing is assigned to this account
    const { data, error } = await supabase.rpc('courier_my_jobs')
    if (error) setError(error.message)
    else setJobs(data || [])
    setLoading(false)
  }, [isCourier])

  useEffect(() => {
    load()
  }, [load])

  const offers = jobs.filter((j) => j.status === 'offered')
  const active = jobs.filter((j) => j.status !== 'completed' && j.status !== 'offered')
  const done = jobs.filter((j) => j.status === 'completed')

  return (
    <Layout>
      <ScrollJump />
      <section className="border-b border-[var(--line)] px-6 py-10">
        <div className="mx-auto max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">Courier</p>
          <h1 className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">
            {profile?.full_name ? `Hi, ${profile.full_name.split(' ')[0]}` : 'Your jobs'}
          </h1>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Tap a job to see the details. Every step you tap is logged with a timestamp, and a photo or signature
            is required to complete a handoff.
          </p>
        </div>
      </section>
      <section className="mx-auto max-w-3xl space-y-4 px-6 py-8">
        {!isCourier && (
          <p className="rounded-xl border border-[var(--wax)]/40 bg-[var(--wax)]/5 p-4 text-sm text-[var(--ink)]">
            <strong>Admin preview.</strong> This is the page couriers see. Jobs assigned to couriers appear in their accounts, not here.
          </p>
        )}
        {isCourier && <PayoutsCard role="courier" />}
        <CourierRates />
        {loading && <p className="font-mono text-sm text-[var(--slate)]">Loading…</p>}
        {error && <p className="text-sm text-[var(--wax)]">{error}</p>}
        {!loading && active.length === 0 && offers.length === 0 && (
          <p className="rounded-xl border border-[var(--line)] bg-white/40 p-5 text-sm text-[var(--slate)]">
            No open jobs right now. New assignments appear here.
          </p>
        )}
        {offers.length > 0 && (
          <>
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">New offers ({offers.length})</p>
            {offers.map((j) => <JobCard key={j.id} job={j} userId={user.id} onChanged={load} />)}
          </>
        )}
        {active.map((j) => <JobCard key={j.id} job={j} userId={user.id} onChanged={load} />)}
        {done.length > 0 && (
          <>
            <p className="pt-4 font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Completed</p>
            {done.map((j) => <JobCard key={j.id} job={j} userId={user.id} onChanged={load} />)}
          </>
        )}
      </section>
    </Layout>
  )
}
