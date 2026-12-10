import { useEffect, useRef, useState } from 'react'

// One short silent video for the homepage. It plays on its own and loops; click the video to
// pause or resume, or use "Replay" to start again. Reduced-motion visitors get a still frame and
// press play. The video has no audio track and everything it says is on screen.
export default function HeroVideo({ className = '' }) {
  const ref = useRef(null)
  const [reduce, setReduce] = useState(false)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    const r = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    setReduce(r)
    if (r) setPlaying(false)
  }, [])

  function toggle() {
    const v = ref.current
    if (!v) return
    if (v.paused) { v.play().catch(() => {}); setPlaying(true) } else { v.pause(); setPlaying(false) }
  }

  function replay() {
    const v = ref.current
    if (!v) return
    v.currentTime = 0
    v.play().catch(() => {})
    setPlaying(true)
  }

  return (
    <div className={className}>
      <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--navy)] shadow-xl">
        <video
          ref={ref}
          className="block w-full cursor-pointer"
          autoPlay={!reduce}
          muted
          loop
          playsInline
          preload={reduce ? 'none' : 'auto'}
          poster="/media/overview-poster.jpg"
          onClick={toggle}
          aria-label="True Doc Pros overview video: online notary, apostilles, embassy legalization and courier services"
        >
          <source src="/media/true-doc-pros-overview.mp4" type="video/mp4" />
        </video>
        {!playing && (
          <button
            type="button"
            onClick={toggle}
            className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-[var(--navy)]/90 px-4 py-2 text-sm font-medium text-[var(--parchment)] shadow-lg backdrop-blur hover:bg-[var(--wax)]"
          >
            <span aria-hidden="true">▶</span> Play
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <span className="text-[var(--slate)]">Apostilles, legalization and how we help · about 1 minute</span>
        <button type="button" onClick={replay} className="font-medium text-[var(--navy)] underline-offset-4 hover:text-[var(--wax)] hover:underline">
          ↺ Replay
        </button>
      </div>
    </div>
  )
}
