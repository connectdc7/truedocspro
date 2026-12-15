import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

const Stars = ({ n }) => (
  <span aria-label={`${n} out of 5 stars`} role="img" className="tracking-widest text-[var(--brass)]">
    {'★'.repeat(n)}<span className="text-[var(--line)]">{'★'.repeat(5 - n)}</span>
  </span>
)

// Real client reviews, added by an admin in the staff dashboard. Shows nothing until there is at least one.
export default function ReviewsSection() {
  const [d, setD] = useState(null)
  useEffect(() => {
    let live = true
    supabase.rpc('public_reviews').then(({ data }) => { if (live && data) setD(data) }).catch(() => {})
    return () => { live = false }
  }, [])
  if (!d || !d.reviews?.length) return null
  return (
    <section className="mx-auto max-w-6xl px-6 py-20" aria-labelledby="reviews-heading">
      <p className="font-mono text-xs uppercase tracking-widest text-[var(--wax)]">What clients say</p>
      <h2 id="reviews-heading" className="font-display mt-2 text-3xl font-semibold text-[var(--ink)]">Reviews from people we have helped</h2>
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {d.reviews.map((r, i) => (
          <figure key={i} className="flex flex-col rounded-2xl border border-[var(--line)] bg-white/50 p-6">
            <Stars n={r.rating} />
            <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-[var(--ink)]/90">“{r.body}”</blockquote>
            <figcaption className="mt-4 text-sm">
              <span className="font-medium text-[var(--ink)]">{r.name}</span>
              {r.detail ? <span className="text-[var(--slate)]"> · {r.detail}</span> : null}
              <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--slate)]">{r.source === 'Google' ? 'Google review' : 'Client feedback'}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      {d.review_url && (
        <p className="mt-8">
          <a href={d.review_url} target="_blank" rel="noopener noreferrer" className="inline-block rounded-full border border-[var(--ink)]/25 px-6 py-3 text-sm font-medium text-[var(--ink)] hover:border-[var(--wax)] hover:text-[var(--wax)]">
            Leave us a review
          </a>
        </p>
      )}
    </section>
  )
}
