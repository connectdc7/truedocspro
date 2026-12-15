import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const input = 'rounded-lg border border-[var(--line)] bg-white/60 px-3 py-2 text-sm outline-none focus:border-[var(--wax)]'
const lab = 'font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]'
const blank = { reviewer_name: '', reviewer_detail: '', rating: 5, body: '', source: 'Google', review_date: new Date().toISOString().slice(0, 10) }

// Admin-only: the reviews shown on the homepage. Only add reviews that real clients actually wrote
// (for example copied from Google, with the client's OK to show their first name and last initial).
export default function ReviewsManager() {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [f, setF] = useState(blank)
  const [editId, setEditId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('site_reviews').select('*').order('review_date', { ascending: false }).order('created_at', { ascending: false })
    setRows(data ?? [])
  }, [])
  useEffect(() => { if (open) load() }, [open, load])

  async function save(e) {
    e.preventDefault()
    setError('')
    const row = { ...f, reviewer_name: f.reviewer_name.trim(), reviewer_detail: f.reviewer_detail.trim() || null, body: f.body.trim(), rating: Number(f.rating) }
    if (!row.reviewer_name) return setError('Enter the reviewer’s first name and last initial, for example “Maria L.”')
    if (row.body.length < 5) return setError('Paste the review text.')
    setBusy(true)
    const { error: err } = editId
      ? await supabase.from('site_reviews').update(row).eq('id', editId)
      : await supabase.from('site_reviews').insert(row)
    setBusy(false)
    if (err) return setError(err.message)
    setF(blank); setEditId(null); load()
  }
  async function toggle(r) { await supabase.from('site_reviews').update({ published: !r.published }).eq('id', r.id); load() }
  async function remove(r) {
    if (!window.confirm('Delete this review for good?')) return
    await supabase.from('site_reviews').delete().eq('id', r.id); load()
  }

  return (
    <section className="mt-6 rounded-xl border border-[var(--line)] bg-white/40">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-4 text-left" aria-expanded={open}>
        <span className="font-display text-lg font-semibold text-[var(--ink)]">Homepage reviews</span>
        <span className="text-xs text-[var(--slate)]">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="space-y-6 border-t border-[var(--line)] px-5 py-5 text-sm text-[var(--ink)]/85">
          <p className="text-xs text-[var(--slate)]">
            The “What clients say” section appears on the homepage once you add your first review, and stays hidden until then. Only add reviews real clients wrote,
            with their permission to show their first name and last initial. Copy the text exactly as written. The “Leave us a review” button uses the Google review link in Platform settings.
          </p>
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="rv-name" className={lab}>Name (first name, last initial)</label><input id="rv-name" value={f.reviewer_name} onChange={(e) => setF({ ...f, reviewer_name: e.target.value })} placeholder="Maria L." maxLength={80} className={`${input} block w-full`} /></div>
            <div><label htmlFor="rv-detail" className={lab}>Detail (optional)</label><input id="rv-detail" value={f.reviewer_detail} onChange={(e) => setF({ ...f, reviewer_detail: e.target.value })} placeholder="Apostille for Spain" maxLength={80} className={`${input} block w-full`} /></div>
            <div className="sm:col-span-2"><label htmlFor="rv-body" className={lab}>Review</label><textarea id="rv-body" rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} maxLength={700} className={`${input} block w-full`} /></div>
            <div><label htmlFor="rv-rating" className={lab}>Stars</label><select id="rv-rating" value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })} className={`${input} block w-full`}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
            <div><label htmlFor="rv-source" className={lab}>Where it came from</label><select id="rv-source" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} className={`${input} block w-full`}><option value="Google">Google review</option><option value="Email">Email or message to us</option><option value="Direct">Told us directly</option></select></div>
            <div><label htmlFor="rv-date" className={lab}>Date</label><input id="rv-date" type="date" value={f.review_date} onChange={(e) => setF({ ...f, review_date: e.target.value })} className={`${input} block w-full`} /></div>
            <div className="sm:col-span-2">
              {error && <p className="mb-2 text-sm text-[var(--wax)]">{error}</p>}
              <button type="submit" disabled={busy} className="rounded-full bg-[var(--wax)] px-5 py-2 text-xs font-medium text-[var(--parchment)] disabled:opacity-50">{editId ? 'Save changes' : 'Add review'}</button>
              {editId && <button type="button" onClick={() => { setEditId(null); setF(blank) }} className="ml-3 text-xs text-[var(--slate)] underline">Cancel</button>}
            </div>
          </form>
          {rows.length === 0 ? <p className="text-xs text-[var(--slate)]">No reviews yet, so nothing shows on the homepage.</p> : (
            <ul className="space-y-3">
              {rows.map((r) => (
                <li key={r.id} className={`rounded-lg border border-[var(--line)] bg-white/60 p-4 ${r.published ? '' : 'opacity-60'}`}>
                  <p className="text-xs text-[var(--slate)]">{'★'.repeat(r.rating)} · {r.reviewer_name}{r.reviewer_detail ? ` · ${r.reviewer_detail}` : ''} · {r.source} · {new Date(r.review_date + 'T12:00:00').toLocaleDateString()}{r.published ? '' : ' · hidden'}</p>
                  <p className="mt-1 text-sm text-[var(--ink)]">{r.body}</p>
                  <div className="mt-2 flex gap-4 text-xs">
                    <button type="button" onClick={() => { setEditId(r.id); setF({ reviewer_name: r.reviewer_name, reviewer_detail: r.reviewer_detail || '', rating: r.rating, body: r.body, source: r.source, review_date: r.review_date }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="text-[var(--wax)] underline">Edit</button>
                    <button type="button" onClick={() => toggle(r)} className="text-[var(--wax)] underline">{r.published ? 'Hide' : 'Show'}</button>
                    <button type="button" onClick={() => remove(r)} className="text-[var(--wax)] underline">Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
