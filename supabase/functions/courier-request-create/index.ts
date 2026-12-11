// supabase/functions/courier-request-create/index.ts
//
// Public (JWT verification OFF). Verifies Turnstile, re-computes the quote on
// the server (the browser's price is never trusted), saves the request, and
// returns a Stripe Checkout URL plus the customer's private tracking token.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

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
// Returns total miles and minutes. Falls back to straight-line estimates if the
// routing service is unavailable.
async function routeThrough(pts: Pt[]) {
  try {
    const coords = pts.map((p) => `${p.lng},${p.lat}`).join(';')
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=false&steps=false`
    const res = await fetch(url, { headers: { 'User-Agent': UA } })
    if (res.ok) {
      const data = await res.json()
      const r = data?.routes?.[0]
      if (r && typeof r.distance === 'number' && Array.isArray(r.legs) && r.legs.length === pts.length - 1) {
        return { approx: false, miles: r.distance / 1609.344, minutes: r.duration / 60 }
      }
    }
  } catch (_) { /* fall through */ }
  let miles = 0
  for (let i = 1; i < pts.length; i++) miles += haversineMiles(pts[i - 1], pts[i]) * 1.3
  return { approx: true, miles, minutes: (miles / 22) * 60 }
}

const MAX_STOPS = 5

const clip = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

// Pickup windows (Eastern time). "asap" is only for same-day requests.
const WINDOWS: Record<string, number> = { asap: 0, '09:00-11:00': 9, '11:00-13:00': 11, '13:00-15:00': 13, '15:00-17:00': 15 }
const MAX_DAYS_AHEAD = 30

function easternNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)!.value
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour: parseInt(get('hour'), 10) }
}

// Returns an error message, or null if the requested pickup time is acceptable.
function checkSchedule(date: string, window: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(window in WINDOWS)) return 'Please choose a pickup date and time window.'
  const now = easternNow()
  if (date < now.date) return 'That pickup date has already passed.'
  const max = new Date(now.date + 'T12:00:00Z')
  max.setUTCDate(max.getUTCDate() + MAX_DAYS_AHEAD)
  if (date > max.toISOString().slice(0, 10)) return `We book up to ${MAX_DAYS_AHEAD} days ahead.`
  if (date === now.date) {
    if (window === 'asap' && now.hour >= 16) return 'It’s too late today for an immediate pickup — please choose tomorrow.'
    if (window !== 'asap' && WINDOWS[window] < now.hour + 1) return 'That time window is too soon or has passed — choose a later window or “as soon as possible”.'
  } else if (window === 'asap') {
    return 'Please choose a time window for a future date.'
  }
  return null
}

// Picks which courier the customer's payment goes to. Only couriers who have finished
// Stripe setup can be picked. Admin setting: automatic (fewest open jobs) or one fixed courier.
// deno-lint-ignore no-explicit-any
async function pickCourier(admin: any, stripe: Stripe, ps: any) {
  const { data: ready } = await admin
    .from('profiles').select('id, stripe_account_id')
    .eq('is_courier', true).eq('stripe_payouts_enabled', true).not('stripe_account_id', 'is', null)
  if (!ready || ready.length === 0) return null
  let order = [...ready]
  if (ps?.courier_assignment === 'fixed' && ps?.fixed_courier_id) {
    const f = ready.find((c: { id: string }) => c.id === ps.fixed_courier_id)
    if (f) order = [f]
  }
  if (order.length > 1) {
    const counts = new Map<string, number>()
    const { data: open } = await admin
      .from('courier_requests').select('courier_id')
      .in('courier_id', order.map((c: { id: string }) => c.id))
      .not('status', 'in', '(pending_payment,cancelled,completed)')
    for (const o of open ?? []) counts.set(o.courier_id, (counts.get(o.courier_id) ?? 0) + 1)
    order.sort((a, b) => (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) || Math.random() - 0.5)
  }
  for (const c of order) {
    try {
      const acct = await stripe.accounts.retrieve(c.stripe_account_id)
      if (acct.charges_enabled) return c as { id: string; stripe_account_id: string }
    } catch (_) { /* try the next courier */ }
  }
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const b = await req.json()
    const contact_name = clip(b.contact_name, 120)
    const contact_email = clip(b.contact_email, 200).toLowerCase()
    const contact_phone = clip(b.contact_phone, 40)
    const item_description = clip(b.item_description, 500)
    const pickup_address = clip(b.pickup_address, 300)
    const dropoff_address = clip(b.dropoff_address, 300)
    const stopAddrs: string[] = (Array.isArray(b.stops) ? b.stops : []).map((x: unknown) => clip(x, 300)).filter(Boolean)
    if (stopAddrs.length > MAX_STOPS) return json({ error: `You can add up to ${MAX_STOPS} extra stops.` }, 400)
    const rush = Boolean(b.rush)
    const tip_cents = Math.max(0, Math.min(10000, Math.round(Number(b.tip_cents) || 0))) // optional tip, up to $100
    const pickup_date = clip(b.pickup_date, 10)
    const pickup_window = clip(b.pickup_window, 11)
    const scheduleError = checkSchedule(pickup_date, pickup_window)
    if (scheduleError) return json({ error: scheduleError }, 400)

    if (!contact_name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact_email) || !item_description || !pickup_address || !dropoff_address) {
      return json({ error: 'Please fill in your name, email, what we’re carrying, and both addresses.' }, 400)
    }

    // Bot check
    const secretKey = Deno.env.get('TURNSTILE_SECRET_KEY')
    if (secretKey) {
      if (!b.captchaToken) return json({ error: 'Please complete the verification check.' }, 400)
      const v = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: secretKey, response: b.captchaToken }),
      })
      if (!(await v.json()).success) return json({ error: 'Verification failed — please try again.' }, 400)
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: rates } = await admin.from('courier_rates').select('*').eq('id', 1).single()
    if (!rates) return json({ error: 'Courier pricing is not set up yet.' }, 500)

    const addrs = [pickup_address, ...stopAddrs, dropoff_address]
    const geo = await geocodeList(addrs)
    const missing = geo.length < addrs.length || geo.some((g) => !g) ? geo.findIndex((g) => !g) : -1
    if (geo.length < addrs.length || missing >= 0) {
      const i = missing >= 0 ? missing : geo.length - 1
      const what = i === 0 ? 'pickup address' : i === addrs.length - 1 ? 'drop-off address' : `stop ${i} address`
      return json({ error: `We couldn’t find the ${what} in DC, Maryland or Virginia. Include the street number, street, city and state.` }, 400)
    }
    const pts = geo as { lat: number; lng: number; label: string }[]
    const pickup = pts[0]
    const dropoff = pts[pts.length - 1]
    const stops = stopAddrs.map((address, i) => ({ address, lat: pts[i + 1].lat, lng: pts[i + 1].lng }))

    const route = await routeThrough(pts)
    const miles = Math.round(route.miles * 10) / 10
    if (miles > Number(rates.max_miles)) {
      return json({ error: `That route is outside our ${rates.max_miles}-mile courier range.` }, 400)
    }
    const route_minutes = Math.max(1, Math.round(route.minutes))
    const quote =
      Math.max(rates.base_fee_cents + Math.round(miles * rates.per_mile_cents), rates.min_fee_cents) +
      (rush ? rates.rush_fee_cents : 0)

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
    const { data: ps } = await admin.from('platform_settings').select('*').eq('id', 1).single()
    const fee = Math.min(ps?.job_fee_cents ?? 500, quote)
    const provider = await pickCourier(admin, stripe, ps)

    const { data: row, error: insErr } = await admin
      .from('courier_requests')
      .insert({
        contact_name, contact_email, contact_phone: contact_phone || null,
        item_description, pickup_address, pickup_lat: pickup.lat, pickup_lng: pickup.lng,
        dropoff_address, dropoff_lat: dropoff.lat, dropoff_lng: dropoff.lng,
        dropoff_contact_name: clip(b.dropoff_contact_name, 120) || null,
        dropoff_contact_phone: clip(b.dropoff_contact_phone, 40) || null,
        notes: clip(b.notes, 1000) || null,
        rush, tip_cents, pickup_date, pickup_window, distance_miles: miles, quote_cents: quote, stops, route_minutes,
        courier_id: provider?.id ?? null,
        stripe_account_id: provider?.stripe_account_id ?? null,
        application_fee_cents: provider ? fee : null,
        notify_email: b.notify_email !== false,
      })
      .select('id, tracking_token')
      .single()
    if (insErr || !row) return json({ error: `Could not save your request: ${insErr?.message}` }, 500)

    const siteUrl = Deno.env.get('SITE_URL') || req.headers.get('origin') || 'https://truedocpros.com'
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: contact_email,
      line_items: [{
        price_data: {
          currency: 'usd',
          unit_amount: quote,
          product_data: { name: `Courier — ${miles} mi${stops.length ? `, ${stops.length} extra stop${stops.length > 1 ? 's' : ''}` : ''}${rush ? ' (rush)' : ''}`, description: item_description.slice(0, 200) },
        },
        quantity: 1,
      }, ...(tip_cents > 0 ? [{
        price_data: { currency: 'usd', unit_amount: tip_cents, product_data: { name: 'Tip for your courier (100% goes to them)' } },
        quantity: 1,
      }] : [])],
      metadata: { courier_request_id: row.id },
      ...(provider && fee > 0 ? { payment_intent_data: { application_fee_amount: fee } } : {}),
      success_url: `${siteUrl}/track/${row.tracking_token}?paid=1`,
      cancel_url: `${siteUrl}/courier-service?cancelled=1`,
    }, provider ? { stripeAccount: provider.stripe_account_id } : undefined)

    await admin.from('courier_requests').update({ stripe_checkout_session_id: session.id }).eq('id', row.id)

    return json({ url: session.url, tracking_token: row.tracking_token, quote_cents: quote, tip_cents })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
