import { useEffect, useRef, useState } from 'react'

// Silent, muted, looping preview of the overview video. Respects reduced-motion
// (shows the still frame instead) and links down to the full video with sound.
export default function HeroLoop({ className = '' }) {
  const ref = useRef(null)
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    setReduce(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
  }, [])
  return (
    <div className={className}>
      <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--navy)] shadow-xl">
        {reduce ? (
          <img src="/media/overview-poster.jpg" alt="" className="block w-full" />
        ) : (
          <video
            ref={ref}
            className="block w-full"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            poster="/media/overview-poster.jpg"
            aria-hidden="true"
            tabIndex={-1}
          >
            <source src="/media/overview-loop.mp4" type="video/mp4" />
          </video>
        )}
      </div>
      <a
        href="#overview"
        className="mt-3 inline-block text-sm font-medium text-[var(--navy)] underline-offset-4 hover:text-[var(--wax)] hover:underline"
      >
        Watch the full video with sound ↓
      </a>
    </div>
  )
}
