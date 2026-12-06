import { useEffect } from 'react'

// Injects (and cleans up) a JSON-LD block for the current page.
export default function useJsonLd(id, data) {
  useEffect(() => {
    if (!data) return undefined
    const el = document.createElement('script')
    el.type = 'application/ld+json'
    el.id = `ld-${id}`
    el.textContent = JSON.stringify(data)
    document.head.appendChild(el)
    return () => el.remove()
  }, [id, data])
}
