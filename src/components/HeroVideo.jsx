import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SERVICE_PRICING, ONLINE_NOTARY, usd } from '../lib/pricing'

// Start times (seconds) of each part of the overview video, so visitors can jump to what they need.
const CHAPTERS = [
  { t: 0, label: 'Overview' },
  { t: 9, label: 'Find your country' },
  { t: 22, label: 'Place an order' },
  { t: 34, label: 'Online notary' },
  { t: 43, label: 'Courier' },
  { t: 53, label: 'Track your order' },
  { t: 61, label: 'Get started' },
]

const SITE = 'https://truedocpros.com'
const VIDEO_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'VideoObject',
  name: 'True Doc Pros overview: apostilles, embassy legalization, online notary and courier',
  description:
    'A walkthrough of True Doc Pros: find your destination country and see the steps and price, order an apostille or embassy legalization, book an online notary, get a local courier quote, and track your order, in DC, Maryland and Virginia.',
  thumbnailUrl: `${SITE}/media/overview-poster-v3.jpg`,
  contentUrl: `${SITE}/media/true-doc-pros-overview-v3.mp4`,
  uploadDate: '2026-12-23',
  duration: 'PT1M15S',
}

function mmss(s) {
  const m = Math.floor(s / 60)
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

// One video for the homepage. It plays silently on its own while it is on screen (and pauses when
// scrolled away, to save battery and data). Clicking it turns the sound on and it keeps going from
// the same moment. Visitors can jump to a part of the video, and when it ends they get clear next
// steps. Reduced-motion and data-saver visitors get a still frame and press play.
export default function HeroVideo({ className = '' }) {
  const ref = useRef(null)
  const wrap = useRef(null)
  const [reduce, setReduce] = useState(false)
  const [sound, setSound] = useState(false) // true once the visitor has chosen sound
  const [started, setStarted] = useState(false) // reduced-motion: has the visitor pressed play
  const [ended, setEnded] = useState(false)
  const [now, setNow] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const saver = navigator.connection?.saveData === true
    setReduce((window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false) || saver)
  }, [])

  // Pause while off screen; resume the silent loop when it comes back (not once the visitor took over).
  useEffect(() => {
    const v = ref.current
    const el = wrap.current
    if (!v || !el || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) { if (!v.paused) v.pause() }
      else if (!sound && !reduce && !ended && v.paused) v.play().catch(() => {})
    }, { threshold: 0.25 })
    io.observe(el)
    return () => io.disconnect()
  }, [sound, reduce, ended])

  function play(fromStart) {
    const v = ref.current
    if (!v) return
    if (fromStart) v.currentTime = 0
    v.muted = false
    v.volume = 1
    v.loop = false
    setSound(true)
    setStarted(true)
    setEnded(false)
    v.play().catch(() => { /* the browser asked for another tap; controls are now showing */ })
  }

  function jump(t) {
    const v = ref.current
    if (!v) return
    v.currentTime = t
    setEnded(false)
    setStarted(true)
    v.play().catch(() => {})
  }

  const showOverlay = !ended && !sound && (!reduce || !started)
  const label = duration ? mmss(duration) : '1:15'

  return (
    <div className={className} ref={wrap}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(VIDEO_JSON_LD) }} />
      <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--navy)] shadow-xl">
        <video
          ref={ref}
          className={`block aspect-video w-full ${sound ? '' : 'cursor-pointer'}`}
          autoPlay={!reduce}
          muted={!sound}
          loop={!sound && !reduce}
          playsInline
          preload={reduce ? 'none' : 'auto'}
          controls={sound}
          poster="/media/overview-poster-v3.jpg"
          onClick={sound ? undefined : () => play(false)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          onEnded={() => { setEnded(true) }}
          aria-label="True Doc Pros overview video: online notary, apostilles, embassy legalization and courier services"
        >
          <source src="/media/true-doc-pros-overview-v3.mp4" type="video/mp4" />
        </video>
        {showOverlay && (
          <button
            type="button"
            onClick={() => play(false)}
            className="absolute bottom-3 left-3 flex min-h-11 items-center gap-2 rounded-full bg-[var(--navy)]/90 px-5 py-2.5 text-sm font-medium text-[var(--parchment)] shadow-lg backdrop-blur hover:bg-[var(--wax)]"
          >
            <span aria-hidden="true">{reduce ? '▶' : '🔊'}</span>
            {reduce ? 'Play with sound' : 'Tap for sound'}
          </button>
        )}
        {ended && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[var(--navy)]/95 p-4 text-center">
            <p className="font-display text-xl font-semibold text-[var(--parchment)] sm:text-3xl">Ready to get started?</p>
            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              <Link to="/portal/new" className="rounded-full bg-[var(--wax)] px-5 py-2.5 text-sm font-medium text-white hover:opacity-90">
                Apostille from {usd(SERVICE_PRICING.apostille.price)}
              </Link>
              <Link to="/online-notary" className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10">
                Online notary {usd(ONLINE_NOTARY.price)}
              </Link>
              <Link to="/courier-service" className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10">
                Courier quote
              </Link>
            </div>
            <button type="button" onClick={() => play(true)} className="text-sm text-white/80 underline-offset-4 hover:underline">
              ↺ Watch again
            </button>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <span className="text-[var(--slate)]">Apostilles, legalization and how we help · {label}</span>
        {sound && !ended && (
          <button type="button" onClick={() => play(true)} className="font-medium text-[var(--navy)] underline-offset-4 hover:text-[var(--wax)] hover:underline">
            ↺ Restart from the beginning
          </button>
        )}
      </div>

      <nav aria-label="Jump to a part of the video" className="mt-2 flex flex-wrap gap-2">
        {CHAPTERS.map((c, i) => {
          const next = CHAPTERS[i + 1]?.t ?? Infinity
          const active = now >= c.t && now < next
          return (
            <button
              key={c.t}
              type="button"
              onClick={() => jump(c.t)}
              aria-current={active ? 'true' : undefined}
              className={`min-h-9 rounded-full border px-3 py-1 text-xs transition-colors ${
                active
                  ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--parchment)]'
                  : 'border-[var(--line)] bg-white/70 text-[var(--slate)] hover:border-[var(--wax)] hover:text-[var(--wax)]'
              }`}
            >
              <span className="font-mono opacity-70">{mmss(c.t)}</span> {c.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
