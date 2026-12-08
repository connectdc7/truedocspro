// supabase/functions/courier-quote/index.ts
//
// Public (JWT verification OFF). Takes a pickup and drop-off address in the
// DC, Maryland and Virginia, works out the driving distance with free OpenStreetMap
// services, and prices it from the shared courier rate card.
// Nothing is saved here — it's only a preview.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// Service area box (DC, Maryland, Virginia): west, north, east, south
const VIEWBOX = '-83.70,39.75,-75.00,36.50' // DC + Maryland + Virginia
const UA = 'TrueDocPros-Courier/1.0 (info@truedocpros.com)'

// US Census geocoder: free, no key, and made for server-side use (primary)
async function geocodeCensus(address: string) {
  const url =
    'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?benchmark=Public_AR_Current&format=json&address=' +
    encodeURIComponent(address)
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`census ${res.status}`)
  const data = await res.json()
  const m = data?.result?.addressMatches?.[0]
  if (!m) return null
  const lng = Number(m.coordinates.x)
  const lat = Number(m.coordinates.y)
  const state = String(m.addressComponents?.state ?? '').toUpperCase()
  if (!['DC', 'MD', 'VA'].includes(state)) return null // outside DC, Maryland and Virginia
  return { lat, lng, label: String(m.matchedAddress) }
}

async function geocodeNominatim(address: string) {
  const url =
    'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&bounded=1' +
    `&viewbox=${VIEWBOX}&q=${encodeURIComponent(address)}`
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`nominatim ${res.status}`)
  const data = await res.json()
  if (!Array.isArray(data) || data.length === 0) return null
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), label: String(data[0].display_name) }
}

// Backup geocoder (Photon) in case the public Nominatim server is busy or blocks us
async function geocodePhoton(address: string) {
  const [w, n, e, s] = VIEWBOX.split(',')
  const url = `https://photon.komoot.io/api/?limit=1&bbox=${w},${s},${e},${n}&q=${encodeURIComponent(address)}`
  const res = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!res.ok) throw new Error(`photon ${res.status}`)
  const data = await res.json()
  const f = data?.features?.[0]
  if (!f) return null
  const [lng, lat] = f.geometry.coordinates
  return { lat, lng, label: [f.properties?.name, f.properties?.street, f.properties?.city].filter(Boolean).join(', ') }
}

async function geocode(address: string) {
  let failed = false
  let answered = false // at least one service replied (even with "no match")
  for (const [name, fn] of [['census', geocodeCensus], ['nominatim', geocodeNominatim], ['photon', geocodePhoton]] as const) {
    try {
      const r = await fn(address)
      answered = true
      if (r) return { ...r, via: name }
    } catch (e) { failed = true; console.error(`geocode ${name} failed:`, String(e)) }
  }
  if (failed && !answered) throw new Error('Address lookup is busy — please try again in a moment.')
  return null
}

type Pt = { lat: number; lng: number }

function haversineMiles(a: Pt, b: Pt) {
  const R = 3958.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

// Geocode several addresses in order. Census is quick and unlimited; the OSM
// fallbacks ask for ~1 request/second, so pause only after one of those was used.
async function geocodeList(addrs: string[]) {
  const out: ({ lat: number; lng: number; label: string; via: string } | null)[] = []
  let slow = false
  for (const a of addrs) {
    if (slow) await new Promise((r) => setTimeout(r, 1100))
    const g = await geocode(a)
    out.push(g)
    slow = !g || g.via !== 'census'
    if (!g) break
  }
  return out
}

// One driving route through every point in order (pickup, stops…, drop-off).
// Returns total/leg miles and minutes plus a map line. Falls back to straight-line
// estimates if the routing service is unavailable.
async function routeThrough(pts: Pt[]) {
  try {
    const coords = pts.map((p) => `${p.lng},${p.lat}`).join(';')
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=simplified&geometries=geojson&steps=false`
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (res.ok) {
      const data = await res.json()
      const r = data?.routes?.[0]
      if (r && typeof r.distance === 'number' && Array.isArray(r.legs) && r.legs.length === pts.length - 1) {
        let line: number[][] = (r.geometry?.coordinates ?? []).map((c: number[]) => [Math.round(c[1] * 1e5) / 1e5, Math.round(c[0] * 1e5) / 1e5])
        if (line.length > 700) {
          const step = Math.ceil(line.length / 700)
          line = line.filter((_, i) => i % step === 0 || i === line.length - 1)
        }
        return {
          approx: false,
          miles: r.distance / 1609.344,
          minutes: r.duration / 60,
          legs: r.legs.map((l: { distance: number; duration: number }) => ({ miles: l.distance / 1609.344, minutes: l.duration / 60 })),
          line,
        }
      }
    }
  } catch (_) { /* fall through */ }
  const legs = pts.slice(1).map((p, i) => {
    const miles = haversineMiles(pts[i], p) * 1.3
    return { miles, minutes: (miles / 22) * 60 }
  })
  return {
    approx: true,
    miles: legs.reduce((s, l) => s + l.miles, 0),
    minutes: legs.reduce((s, l) => s + l.minutes, 0),
    legs,
    line: pts.map((p) => [p.lat, p.lng]),
  }
}

const MAX_STOPS = 5

// Light per-instance rate limit so the free map services aren't hammered
const hits = new Map<string, number[]>()
function limited(ip: string) {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  hits.set(ip, recent)
  return recent.length > 15
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    if (limited(ip)) return json({ error: 'Too many quote requests — please wait a minute and try again.' }, 429)

    const body = await req.json()
    const { pickup_address, dropoff_address, rush } = body
    if (!pickup_address?.trim() || !dropoff_address?.trim()) {
      return json({ error: 'Please enter both a pickup and a drop-off address.' }, 400)
    }
    const stopAddrs: string[] = (Array.isArray(body.stops) ? body.stops : [])
      .map((x: unknown) => String(x ?? '').trim().slice(0, 300))
      .filter(Boolean)
    if (stopAddrs.length > MAX_STOPS) return json({ error: `You can add up to ${MAX_STOPS} extra stops.` }, 400)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: rates } = await admin.from('courier_rates').select('*').eq('id', 1).single()
    if (!rates) return json({ error: 'Courier pricing is not set up yet.' }, 500)

    const addrs = [String(pickup_address), ...stopAddrs, String(dropoff_address)]
    const geo = await geocodeList(addrs)
    const missing = geo.length < addrs.length || geo.some((g) => !g) ? geo.findIndex((g) => !g) : -1
    if (geo.length < addrs.length || missing >= 0) {
      const i = missing >= 0 ? missing : geo.length - 1
      const what = i === 0 ? 'pickup address' : i === addrs.length - 1 ? 'drop-off address' : `stop ${i} address`
      return json({ error: `We couldn’t find the ${what} in DC, Maryland or Virginia. Include the street number, street, city and state (e.g. 1600 Pennsylvania Ave NW, Washington, DC).` }, 400)
    }
    const pts = geo as { lat: number; lng: number; label: string }[]

    const route = await routeThrough(pts)
    const miles = Math.round(route.miles * 10) / 10
    if (miles > Number(rates.max_miles)) {
      return json({ error: `That route is ${miles} miles, which is outside our ${rates.max_miles}-mile courier range. Remove a stop or contact us for a custom quote.` }, 400)
    }

    const mileageCents = Math.round(miles * rates.per_mile_cents)
    const subtotal = rates.base_fee_cents + mileageCents
    const minApplied = subtotal < rates.min_fee_cents
    const rushCents = rush ? rates.rush_fee_cents : 0
    const quote = Math.max(subtotal, rates.min_fee_cents) + rushCents

    return json({
      distance_miles: miles,
      drive_minutes: Math.max(1, Math.round(route.minutes)),
      approximate_route: route.approx,
      quote_cents: quote,
      pickup_label: pts[0].label,
      dropoff_label: pts[pts.length - 1].label,
      stops: pts.slice(1, -1).map((p) => ({ lat: p.lat, lng: p.lng, label: p.label })),
      points: pts.map((p) => ({ lat: p.lat, lng: p.lng, label: p.label })),
      legs: route.legs.map((l) => ({ miles: Math.round(l.miles * 10) / 10, minutes: Math.max(1, Math.round(l.minutes)) })),
      line: route.line,
      breakdown: {
        base_fee_cents: rates.base_fee_cents,
        per_mile_cents: rates.per_mile_cents,
        mileage_cents: mileageCents,
        rush_cents: rushCents,
        minimum_applied: minApplied,
        min_fee_cents: rates.min_fee_cents,
      },
    })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
