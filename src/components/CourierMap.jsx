import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Whole service area: Washington, DC, Maryland and Virginia
const REGION = L.latLngBounds([36.5, -83.7], [39.75, -75.0])
const REGION_PAD = L.latLngBounds([36.0, -84.5], [40.3, -74.3])

const pin = (label, kind) =>
  L.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 13px 'Public Sans',system-ui,sans-serif;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);background:${
      kind === 'end' ? '#9A6B0F' : '#0B2E6B'
    };color:#fff">${label}</div>`,
  })

// Live map of DC, Maryland and Virginia. `points` are the places picked so far
// ([{lat,lng,kind}]), `line` is the driving route once priced.
export default function CourierMap({ points = [], line = null, className = '' }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)

  useEffect(() => {
    const m = L.map(el.current, {
      maxBounds: REGION_PAD,
      maxBoundsViscosity: 0.8,
      minZoom: 6,
      scrollWheelZoom: false,
      attributionControl: true,
    })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m)
    m.fitBounds(REGION)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    // Enable wheel zoom only after the visitor clicks the map, so page scrolling isn't hijacked
    m.once('click', () => m.scrollWheelZoom.enable())
    return () => { m.remove(); map.current = null }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    layer.current.clearLayers()
    const latlngs = points.map((p) => [p.lat, p.lng])
    if (line && line.length > 1) {
      L.polyline(line, { color: '#fff', weight: 9, opacity: 0.9 }).addTo(layer.current)
      L.polyline(line, { color: '#0B2E6B', weight: 5, opacity: 0.95 }).addTo(layer.current)
    }
    points.forEach((p, i) => {
      const label = p.kind === 'start' ? 'A' : p.kind === 'end' ? 'B' : String(i)
      L.marker([p.lat, p.lng], { icon: pin(label, p.kind), title: p.title || '' }).addTo(layer.current)
    })
    const b = L.latLngBounds(latlngs.concat(line && line.length > 1 ? line : []))
    if (latlngs.length > 1) m.fitBounds(b, { padding: [40, 40], maxZoom: 15 })
    else if (latlngs.length === 1) m.setView(latlngs[0], 13)
    else m.fitBounds(REGION)
  }, [points, line])

  return (
    <div
      ref={el}
      className={className}
      role="img"
      aria-label="Map of Washington, DC, Maryland and Virginia showing your courier route"
    />
  )
}
