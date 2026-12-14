import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Every new page opens at the top (the browser would otherwise keep the previous page's scroll position).
// Links that point to a section on the page (#something) are left alone.
export default function ScrollToTop() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) return
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
}
