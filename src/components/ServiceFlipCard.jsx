import { useState } from 'react'
import { Link } from 'react-router-dom'

export default function ServiceFlipCard({ name, turnaround, definition, frontVisual, checker, gets, steps, cta, chip, points, startCta }) {
  const [flipped, setFlipped] = useState(false)

  return (
    <div
      className={`flip-card h-[650px] max-[400px]:h-[700px] md:h-[600px] lg:h-[540px] cursor-pointer ${flipped ? 'flipped' : ''}`}
      onClick={() => setFlipped((f) => !f)}
    >
      <div className="flip-card-inner">
        {/* Front */}
        <div className="flip-card-face overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-sm transition-shadow hover:shadow-md flex flex-col">
          <div className="relative flex h-[260px] md:h-[230px] shrink-0 items-center justify-center bg-gradient-to-br from-[#0B2E6B] via-[#123F8C] to-[#1B4FA6]">
            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full border border-white/10" />
            <div aria-hidden="true" className="pointer-events-none absolute -left-8 -bottom-12 h-36 w-36 rounded-full border border-white/10" />
            {chip && (
              <span className="absolute left-4 top-4 rounded-full bg-[var(--gold)] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--navy)]">{chip}</span>
            )}
            {frontVisual && <div className="h-[170px] w-[170px] md:h-[160px] md:w-[160px] shrink-0 rounded-2xl bg-white/95 p-2 shadow-lg">{frontVisual}</div>}
          </div>
          <div className="flex flex-1 flex-col p-6">
            <h3 className="font-display text-xl font-semibold text-[var(--ink)]">{name}</h3>
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-[var(--brass)]">Turnaround: {turnaround}</p>
            {points && (
              <ul className="mt-4 space-y-2 text-sm text-[var(--slate)]">
                {points.map((t) => (
                  <li key={t} className="flex gap-2">
                    <svg className="mt-0.5 h-4 w-4 shrink-0 text-[var(--wax)]" viewBox="0 0 20 20" fill="none"><path d="M4 10.5l4 4 8-9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto flex items-center gap-3 pt-4">
              {startCta && (
                <Link to={startCta.to} onClick={(e) => e.stopPropagation()} className="rounded-full bg-[var(--navy)] px-5 py-2.5 text-sm font-medium text-[var(--parchment)] hover:bg-[var(--wax)] transition-colors">{startCta.label}</Link>
              )}
              <button type="button" onClick={(e) => { e.stopPropagation(); setFlipped(true) }} aria-expanded={flipped} className="flex items-center gap-1.5 text-left font-mono text-xs text-[var(--wax)]">
                What it means
                <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
                  <path d="M4 10h12M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {/* Back */}
        <div className="flip-card-face flip-card-back rounded-2xl border border-[var(--wax)]/30 bg-[var(--parchment-dim)] p-6 flex flex-col overflow-y-auto">
          <h3 className="font-display text-base font-semibold text-[var(--ink)]">{name}</h3>
          <p className="mt-2 text-xs leading-relaxed text-[var(--slate)]">{definition}</p>

          {steps && (
            <ol className="mt-3 flex items-start justify-between gap-1" aria-label={`How ${name} works, in three steps`}>
              {steps.map((t, i) => (
                <li key={t} className="relative flex-1 text-center">
                  {i > 0 && <span aria-hidden="true" className="absolute left-[-50%] right-[50%] top-3 h-px bg-[var(--wax)]/35" />}
                  <span className="relative mx-auto flex h-6 w-6 items-center justify-center rounded-full bg-[var(--wax)] font-mono text-[11px] text-[var(--parchment)]">{i + 1}</span>
                  <span className="mt-1.5 block text-[11px] leading-tight text-[var(--ink)]">{t}</span>
                </li>
              ))}
            </ol>
          )}

          {gets && (
            <dl className="mt-3 space-y-1.5 rounded-lg border border-[var(--line)] bg-white/70 p-3 text-[11px] leading-snug">
              {[['You send', gets.send], ['You get back', gets.back], ['How long', gets.time], ['Price', gets.price]].map(([k, v]) => (
                <div key={k} className="flex gap-2"><dt className="w-[4.6rem] shrink-0 font-mono uppercase tracking-wide text-[var(--slate)]">{k}</dt><dd className="text-[var(--ink)]">{v}</dd></div>
              ))}
            </dl>
          )}

          {checker && <div className="mt-3">{checker}</div>}

          {cta && (
            <Link to={cta.to} onClick={(e) => e.stopPropagation()} className="mt-3 block rounded-full bg-[var(--wax)] px-4 py-2 text-center text-xs font-medium text-[var(--parchment)] hover:bg-[var(--wax-dark)]">{cta.label}</Link>
          )}

          <button type="button" onClick={(e) => { e.stopPropagation(); setFlipped(false) }} className="mt-auto pt-3 text-left font-mono text-[10px] uppercase tracking-widest text-[var(--wax)]">
            Tap to flip back
          </button>
        </div>
      </div>
    </div>
  )
}
