// supabase/functions/courier-track/index.ts
//
// Public (JWT verification OFF). The customer's private tracking token is
// the only key. Returns a safe view of the request and its timeline.
// If the customer comes back from Stripe before the webhook has fired, this
// also confirms payment directly with Stripe. Can also save notification prefs.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

async function sendEmail(to: string, subject: string, inner: string) {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return
  const from = Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>'
  const html = `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#0F1B33;">${inner}
    <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
    <div style="text-align:center;margin-top:20px;"><img src="https://truedocpros.com/email-seal.png" width="56" height="56" alt="True Doc Pros" /></div></div>`
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html }),
  })
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const stopsLine = (r: any) => (Array.isArray(r.stops) ? r.stops.map((s: any, i: number) => `<strong>Stop ${i + 1}:</strong> ${esc(s.address)}<br/>`).join('') : '')

const WINDOW_LABELS: Record<string, string> = {
  asap: 'As soon as possible',
  '09:00-11:00': '9–11 am',
  '11:00-13:00': '11 am–1 pm',
  '13:00-15:00': '1–3 pm',
  '15:00-17:00': '3–5 pm',
}
function whenText(r: { pickup_date?: string | null; pickup_window?: string | null }) {
  if (!r.pickup_date) return ''
  const d = new Date(r.pickup_date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
  return `${d}, ${WINDOW_LABELS[r.pickup_window || 'asap'] || ''}`
}

// Sends the "booked" email to the customer and the alert to you, exactly once
// (whichever function flips confirmation_sent first does the sending).
async function sendBookingEmails(admin: any, id: string) {
  const { data: r } = await admin.from('courier_requests').select('*').eq('id', id).maybeSingle()
  if (!r || r.status === 'pending_payment' || r.status === 'cancelled' || r.confirmation_sent) return
  const { data: claimed } = await admin
    .from('courier_requests').update({ confirmation_sent: true }).eq('id', r.id).eq('confirmation_sent', false).select('id')
  if (!claimed || claimed.length === 0) return
  const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
  const link = `${siteUrl}/track/${r.tracking_token}`
  const price = `$${(r.quote_cents / 100).toFixed(2)}`
  const when = whenText(r)
  if (r.notify_email) {
    await sendEmail(r.contact_email, 'Your courier is booked — track it here', `
      <h2 style="font-family:Georgia,serif;">Courier booked</h2>
      <p>Hi ${esc(r.contact_name.split(' ')[0])}, we received your payment of <strong>${price}</strong>.</p>
      ${when ? `<p><strong>Pickup time:</strong> ${esc(when)}</p>` : ''}
      <p><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/>${stopsLine(r)}<strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
      <p>We'll email you as your courier is assigned, picks up, and delivers.</p>
      <p><a href="${link}" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Track your package</a></p>`)
  }
  await sendEmail(Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com', `New paid courier request — ${price}${when ? ' — ' + when : ''}`, `
    <h2 style="font-family:Georgia,serif;">New courier request</h2>
    <p>${esc(r.contact_name)} (${esc(r.contact_email)}${r.contact_phone ? ', ' + esc(r.contact_phone) : ''}) — ${price}${r.rush ? ' — RUSH' : ''}</p>
    ${when ? `<p><strong>Pickup time:</strong> ${esc(when)}</p>` : ''}
    <p><strong>Item:</strong> ${esc(r.item_description)}<br/><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/>${stopsLine(r)}<strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
    <p><a href="${siteUrl}/staff/courier-requests">Assign a courier</a></p>`)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { token, notify_email } = await req.json()
    if (!token || typeof token !== 'string' || token.length < 16) return json({ error: 'Tracking link not found.' }, 404)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    let { data: r } = await admin.from('courier_requests').select('*').eq('tracking_token', token).maybeSingle()
    if (!r) return json({ error: 'Tracking link not found.' }, 404)

    if (typeof notify_email === 'boolean') {
      await admin.from('courier_requests').update({ notify_email }).eq('id', r.id)
      r = { ...r, notify_email }
    }

    // Confirm payment with Stripe if the webhook hasn't yet
    if (r.status === 'pending_payment' && r.stripe_checkout_session_id) {
      try {
        const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
        const session = await stripe.checkout.sessions.retrieve(r.stripe_checkout_session_id, undefined, r.stripe_account_id ? { stripeAccount: r.stripe_account_id } : undefined)
        if (session.payment_status === 'paid') {
          await admin
            .from('courier_requests')
            .update({
              status: 'paid',
              paid_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...(typeof session.payment_intent === 'string' ? { stripe_payment_intent_id: session.payment_intent } : {}),
            })
            .eq('id', r.id)
            .eq('status', 'pending_payment')
          r = { ...r, status: 'paid', paid_at: new Date().toISOString() }
        }
      } catch (_) { /* leave as pending */ }
    }

    // Make sure the booking emails went out (no-op if the webhook already sent them)
    try { await sendBookingEmails(admin, r.id) } catch (_) { /* ignore */ }

    const { data: jobs } = await admin.from('courier_jobs').select('id, created_at').eq('request_id', r.id).neq('status', 'cancelled').order('created_at')
    const { data: events } = await admin
      .from('custody_events')
      .select('event, note, recipient_name, created_at')
      .eq('request_id', r.id)
      .order('created_at')

    return json({
      request: {
        first_name: r.contact_name.split(' ')[0],
        item_description: r.item_description,
        pickup_address: r.pickup_address,
        dropoff_address: r.dropoff_address,
        stops: (Array.isArray(r.stops) ? r.stops : []).map((x: any) => ({ address: x.address })),
        route_minutes: r.route_minutes,
        rush: r.rush,
        distance_miles: r.distance_miles,
        quote_cents: r.quote_cents,
        tip_cents: r.tip_cents ?? 0,
        late_tip_cents: r.late_tip_cents ?? 0,
        can_tip: r.status === 'completed' && Boolean(r.stripe_account_id) && !r.late_tip_session_id,
        status: r.status,
        notify_email: r.notify_email,
        created_at: r.created_at,
        paid_at: r.paid_at,
        pickup_date: r.pickup_date,
        pickup_window: r.pickup_window,
        cancelled_at: r.cancelled_at,
        refunded: Boolean(r.refunded_at),
        assigned_at: jobs && jobs.length ? jobs[0].created_at : null,
      },
      events: events ?? [],
    })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
