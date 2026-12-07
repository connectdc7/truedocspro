import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import { JOB_TYPES, STATUS_LABELS, eventLabel, fmt } from '../lib/courier'

const EMPTY = { courier_id: '', job_type: 'pickup', location_name: '', address: '', contact_name: '', contact_phone: '', instructions: '', scheduled_for: '' }

// Staff-side: assign courier jobs for an order and review the chain of custody.
export default function CourierJobsPanel({ orderId }) {
  const { user } = useAuth()
  const [couriers, setCouriers] = useState([])
  const [jobs, setJobs] = useState([])
  const [events, setEvents] = useState([])
  const [proofUrls, setProofUrls] = useState({})
  const [form, setForm] = useState(EMPTY)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const [{ data: j }, { data: e }] = await Promise.all([
      supabase.from('courier_jobs').select('*').eq('order_id', orderId).order('created_at'),
      supabase.from('custody_events').select('*').eq('order_id', orderId).order('created_at'),
    ])
    setJobs(j || [])
    setEvents(e || [])
    const paths = (e || []).flatMap((x) => [x.photo_path, x.signature_path]).filter(Boolean)
    if (paths.length) {
      const { data } = await supabase.storage.from('courier-proof').createSignedUrls(paths, 3600)
      const map = {}
      ;(data || []).forEach((d) => { if (d.signedUrl) map[d.path] = d.signedUrl })
      setProofUrls(map)
    }
  }, [orderId])

  useEffect(() => {
    load()
    supabase.rpc('list_couriers').then(({ data }) => setCouriers(data || []))
  }, [load])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const nameOf = (id) => {
    const c = couriers.find((x) => x.id === id)
    return c ? c.full_name || c.email : 'Courier'
  }

  async function create(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { data: created, error } = await supabase.from('courier_jobs').insert({
      order_id: orderId,
      courier_id: form.courier_id,
      job_type: form.job_type,
      location_name: form.location_name || null,
      address: form.address || null,
      contact_name: form.contact_name || null,
      contact_phone: form.contact_phone || null,
      instructions: form.instructions || null,
      scheduled_for: form.scheduled_for ? new Date(form.scheduled_for).toISOString() : null,
      status: 'offered',
      created_by: user.id,
    }).select('id').single()
    setBusy(false)
    if (error) return setError(error.message)
    supabase.functions.invoke('courier-offer', { body: { job_id: created.id, event: 'offered' } }).catch(() => {})
    setForm(EMPTY)
    setAdding(false)
    load()
  }

  async function cancel(job) {
    const { error } = await supabase.from('courier_jobs').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', job.id)
    if (error) setError(error.message)
    else load()
  }

  const input = 'mt-1 w-full rounded-lg border border-[var(--line)] bg-white/70 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
  const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'

  return (
    <div className="mt-6 rounded-2xl border border-[var(--line)] bg-white/40 p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-xs uppercase tracking-widest text-[var(--slate)]">Courier &amp; chain of custody</p>
        <button type="button" onClick={() => setAdding((a) => !a)} className="rounded-full bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax)]">
          {adding ? 'Cancel' : '+ Offer courier job'}
        </button>
      </div>

      {adding && (
        <form onSubmit={create} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className={lab}>Courier</label>
            <select required value={form.courier_id} onChange={set('courier_id')} className={input}>
              <option value="">Choose…</option>
              {couriers.map((c) => <option key={c.id} value={c.id}>{c.full_name || c.email}</option>)}
            </select>
            {couriers.length === 0 && <p className="mt-1 text-xs text-[var(--slate)]">No couriers yet — an admin adds them on the Team page.</p>}
          </div>
          <div>
            <label className={lab}>Job</label>
            <select value={form.job_type} onChange={set('job_type')} className={input}>
              {Object.entries(JOB_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div><label className={lab}>Place name</label><input value={form.location_name} onChange={set('location_name')} placeholder="e.g. Embassy of Nigeria" className={input} /></div>
          <div><label className={lab}>Address</label><input value={form.address} onChange={set('address')} className={input} /></div>
          <div><label className={lab}>Contact there</label><input value={form.contact_name} onChange={set('contact_name')} className={input} /></div>
          <div><label className={lab}>Contact phone</label><input type="tel" value={form.contact_phone} onChange={set('contact_phone')} className={input} /></div>
          <div><label className={lab}>Needed by</label><input type="datetime-local" value={form.scheduled_for} onChange={set('scheduled_for')} className={input} /></div>
          <div className="sm:col-span-2"><label className={lab}>Instructions</label><textarea rows={2} value={form.instructions} onChange={set('instructions')} className={input} /></div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={busy} className="rounded-full bg-[var(--wax)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)] disabled:opacity-50">
              {busy ? 'Assigning…' : 'Assign job'}
            </button>
          </div>
        </form>
      )}
      {error && <p className="mt-3 text-sm text-[var(--wax)]">{error}</p>}

      <div className="mt-5 space-y-2">
        {jobs.length === 0 && <p className="text-sm text-[var(--slate)]">No courier jobs for this order.</p>}
        {jobs.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-white/60 px-4 py-3 text-sm">
            <span>
              <strong>{JOB_TYPES[j.job_type]}</strong>
              {j.location_name ? ` · ${j.location_name}` : ''} · {nameOf(j.courier_id)}
            </span>
            <span className="flex items-center gap-3">
              <span className="font-mono text-[11px] uppercase text-[var(--slate)]">{STATUS_LABELS[j.status]}</span>
              {['offered', 'assigned', 'en_route'].includes(j.status) && (
                <button type="button" onClick={() => cancel(j)} className="text-xs text-[var(--wax)] underline">Cancel job</button>
              )}
            </span>
          </div>
        ))}
      </div>

      {events.length > 0 && (
        <div className="mt-5">
          <p className={lab}>Custody log</p>
          <ol className="mt-2 space-y-3 border-l-2 border-[var(--wax)]/40 pl-4">
            {events.map((e) => (
              <li key={e.id} className="text-sm text-[var(--ink)]">
                <p>
                  <span className="font-mono text-xs text-[var(--slate)]">{fmt(e.created_at)}</span> — <strong>{eventLabel(e.event)}</strong>
                  {' · '}{nameOf(e.actor_id)}
                  {e.recipient_name ? ` · received by ${e.recipient_name}` : ''}
                </p>
                {e.note && <p className="text-[var(--slate)]">{e.note}</p>}
                <div className="mt-1 flex gap-2">
                  {e.photo_path && proofUrls[e.photo_path] && (
                    <a href={proofUrls[e.photo_path]} target="_blank" rel="noreferrer"><img src={proofUrls[e.photo_path]} alt="Proof" className="h-20 rounded border border-[var(--line)]" /></a>
                  )}
                  {e.signature_path && proofUrls[e.signature_path] && (
                    <a href={proofUrls[e.signature_path]} target="_blank" rel="noreferrer"><img src={proofUrls[e.signature_path]} alt="Signature" className="h-20 rounded border border-[var(--line)] bg-white" /></a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
