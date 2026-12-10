import { useEffect, useRef, useState } from 'react'

// One video for the homepage: starts playing silently on its own. Clicking it turns the sound on
// and it keeps going from the same moment. Once the sound is on, normal video controls appear and
// "Restart from the beginning" is offered. Reduced-motion visitors get a still frame and press play.
export default function HeroVideo({ className = '' }) {
  const ref = useRef(null)
  const [reduce, setReduce] = useState(false)
  const [sound, setSound] = useState(false) // true once the visitor has chosen sound
  const [started, setStarted] = useState(false) // reduced-motion: has the visitor pressed play

  useEffect(() => {
    setReduce(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  }, [])

  function turnOnSound() {
    const v = ref.current
    if (!v) return
    v.muted = false
    v.volume = 1
    v.loop = false
    setSound(true)
    setStarted(true)
    v.play().catch(() => { /* the browser asked for another tap; controls are now showing */ })
  }

  function restart() {
    const v = ref.current
    if (!v) return
    v.currentTime = 0
    v.muted = false
    v.loop = false
    setSound(true)
    setStarted(true)
    v.play().catch(() => {})
  }

  const showOverlay = !sound && (!reduce || !started)

  return (
    <div className={className}>
      <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--navy)] shadow-xl">
        <video
          ref={ref}
          className={`block w-full ${sound ? '' : 'cursor-pointer'}`}
          autoPlay={!reduce}
          muted={!sound}
          loop={!sound && !reduce}
          playsInline
          preload={reduce ? 'none' : 'auto'}
          controls={sound}
          poster="/media/overview-poster.jpg"
          onClick={sound ? undefined : turnOnSound}
          aria-label="True Doc Pros overview video: online notary, apostilles, embassy legalization and courier services"
        >
          <source src="/media/true-doc-pros-overview.mp4" type="video/mp4" />
        </video>
        {showOverlay && (
          <button
            type="button"
            onClick={turnOnSound}
            className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-[var(--navy)]/90 px-4 py-2 text-sm font-medium text-[var(--parchment)] shadow-lg backdrop-blur hover:bg-[var(--wax)]"
          >
            <span aria-hidden="true">{reduce ? '▶' : '🔊'}</span>
            {reduce ? 'Play with sound' : 'Tap for sound'}
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <span className="text-[var(--slate)]">Apostilles, legalization and how we help · 2 min 40 sec</span>
        {sound && (
          <button type="button" onClick={restart} className="font-medium text-[var(--navy)] underline-offset-4 hover:text-[var(--wax)] hover:underline">
            ↺ Restart from the beginning
          </button>
        )}
      </div>
    </div>
  )
}
