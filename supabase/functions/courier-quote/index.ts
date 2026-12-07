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
      if (r) return r
    } catch (e) { failed = true; console.error(`geocode ${name} failed:`, String(e)) }
  }
  if (failed && !answered) throw new Error('Address lookup is busy — please try again in a moment.')
  return null
}

function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 3958.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

async function drivingMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=false`
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (res.ok) {
      const data = await res.json()
      const meters = data?.routes?.[0]?.distance
      if (typeof meters === 'number') return meters / 1609.344
    }
  } catch (_) { /* fall through */ }
  // Fallback: straight-line distance with a typical road factor
  return haversineMiles(a, b) * 1.3
}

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

    const { pickup_address, dropoff_address, rush } = await req.json()
    if (!pickup_address?.trim() || !dropoff_address?.trim()) {
      return json({ error: 'Please enter both a pickup and a drop-off address.' }, 400)
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: rates } = await admin.from('courier_rates').select('*').eq('id', 1).single()
    if (!rates) return json({ error: 'Courier pricing is not set up yet.' }, 500)

    const pickup = await geocode(String(pickup_address))
    if (!pickup) return json({ error: 'We couldn’t find the pickup address in DC, Maryland or Virginia. Include the street number, street, city and state (e.g. 1600 Pennsylvania Ave NW, Washington, DC).' }, 400)
    await new Promise((r) => setTimeout(r, 1100)) // be gentle with the lookup services
    const dropoff = await geocode(String(dropoff_address))
    if (!dropoff) return json({ error: 'We couldn’t find the drop-off address in DC, Maryland or Virginia. Include the street number, street, city and state.' }, 400)

    const miles = Math.round((await drivingMiles(pickup, dropoff)) * 10) / 10
    if (miles > Number(rates.max_miles)) {
      return json({ error: `That trip is ${miles} miles, which is outside our ${rates.max_miles}-mile courier range. Contact us for a custom quote.` }, 400)
    }

    const mileageCents = Math.round(miles * rates.per_mile_cents)
    const subtotal = rates.base_fee_cents + mileageCents
    const minApplied = subtotal < rates.min_fee_cents
    const rushCents = rush ? rates.rush_fee_cents : 0
    const quote = Math.max(subtotal, rates.min_fee_cents) + rushCents

    return json({
      distance_miles: miles,
      quote_cents: quote,
      pickup_label: pickup.label,
      dropoff_label: dropoff.label,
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
