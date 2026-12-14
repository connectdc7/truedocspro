import { useEffect, useState } from 'react'

// A round button at the bottom right of long pages: jumps to the bottom while you are near the top,
// and back to the top once you have scrolled down.
export default function ScrollJump() {
  const [down, setDown] = useState(true) // true = button goes to the bottom, false = button goes to the top
  const [show, setShow] = useState(false)

  useEffect(() => {
    function update() {
      const max = document.documentElement.scrollHeight - window.innerHeight
      setShow(max > 600)
      setDown(window.scrollY < max * 0.4)
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    const t = setInterval(update, 1500) // pages grow as content loads
    return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); clearInterval(t) }
  }, [])

  if (!show) return null
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const go = () => window.scrollTo({ top: down ? document.documentElement.scrollHeight : 0, behavior: reduce ? 'auto' : 'smooth' })
  return (
    <button
      type="button"
      onClick={go}
      aria-label={down ? 'Jump to the bottom of the page' : 'Back to the top of the page'}
      className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[var(--navy)] px-4 py-3 text-sm font-medium text-[var(--parchment)] shadow-lg transition-colors hover:bg-[var(--wax)]"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {down ? <path d="M12 5v14M5 12l7 7 7-7" /> : <path d="M12 19V5M5 12l7-7 7 7" />}
      </svg>
      {down ? 'Bottom' : 'Top'}
    </button>
  )
}
