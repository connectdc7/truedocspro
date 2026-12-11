// supabase/functions/courier-tip/index.ts
//
// Public (JWT verification OFF); the customer's private tracking token is the key.
// After a delivery is complete the customer can leave a tip. The tip is a direct charge on the
// courier's own Stripe account with no platform fee, so 100% goes to the courier.
//   { action: 'create',  token, amount_cents }  -> { url } (Stripe Checkout)
//   { action: 'confirm', token, session_id }    -> { ok, late_tip_cents } (verified with Stripe, once)

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { action, token, amount_cents, session_id } = await req.json()
    if (!token || typeof token !== 'string' || token.length < 16) return json({ error: 'Tracking link not found.' }, 404)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: r } = await admin.from('courier_requests').select('*').eq('tracking_token', token).maybeSingle()
    if (!r) return json({ error: 'Tracking link not found.' }, 404)
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })

    if (action === 'create') {
      if (r.status !== 'completed') return json({ error: 'You can tip once the delivery is complete.' })
      if (!r.stripe_account_id) return json({ error: 'Tipping is not available for this delivery.' })
      if (r.late_tip_session_id) return json({ error: 'You already left a tip for this delivery. Thank you!' })
      const cents = Math.round(Number(amount_cents) || 0)
      if (cents < 100 || cents > 10000) return json({ error: 'Please choose a tip between $1 and $100.' })
      const siteUrl = Deno.env.get('SITE_URL') || req.headers.get('origin') || 'https://truedocpros.com'
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: r.contact_email,
        line_items: [{
          price_data: { currency: 'usd', unit_amount: cents, product_data: { name: 'Tip for your courier (100% goes to them)' } },
          quantity: 1,
        }],
        metadata: { courier_tip_for: r.id },
        success_url: `${siteUrl}/track/${r.tracking_token}?tip=1&cs={CHECKOUT_SESSION_ID}`,
        cancel_url: `${siteUrl}/track/${r.tracking_token}`,
      }, { stripeAccount: r.stripe_account_id })
      return json({ url: session.url })
    }

    if (action === 'confirm') {
      if (!r.stripe_account_id || typeof session_id !== 'string' || !session_id.startsWith('cs_')) return json({ ok: false })
      if (r.late_tip_session_id) return json({ ok: true, late_tip_cents: r.late_tip_cents })
      const session = await stripe.checkout.sessions.retrieve(session_id, undefined, { stripeAccount: r.stripe_account_id })
      if (session.payment_status !== 'paid' || session.metadata?.courier_tip_for !== r.id) return json({ ok: false })
      const { data: claimed } = await admin.from('courier_requests')
        .update({ late_tip_cents: session.amount_total ?? 0, late_tip_session_id: session.id })
        .eq('id', r.id).is('late_tip_session_id', null).select('late_tip_cents')
      return json({ ok: true, late_tip_cents: claimed?.[0]?.late_tip_cents ?? r.late_tip_cents })
    }
    return json({ error: 'Unknown action.' }, 400)
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
