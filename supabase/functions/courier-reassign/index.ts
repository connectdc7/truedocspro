// supabase/functions/courier-reassign/index.ts
//
// JWT verification ON (admins only, checked below). Switches a courier request to a
// different courier. Because customers pay the courier's own Stripe account directly, the
// payment has to move with the courier: an already-paid request is refunded on the old
// account (including the platform fee) and the customer gets a fresh pay link for the new one.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const authHeader = req.headers.get('Authorization') ?? ''
    const { data: userData } = await admin.auth.getUser(authHeader.replace('Bearer ', ''))
    const user = userData?.user
    if (!user) return json({ error: 'Not signed in.' }, 401)
    const { data: me } = await admin.from('profiles').select('is_admin').eq('id', user.id).maybeSingle()
    if (!me?.is_admin) return json({ error: 'Only admins can switch couriers.' }, 403)

    const { request_id, courier_id } = await req.json()
    if (!request_id || !courier_id) return json({ error: 'Missing request or courier.' }, 400)

    const { data: r } = await admin.from('courier_requests').select('*').eq('id', request_id).maybeSingle()
    if (!r) return json({ error: 'Request not found.' }, 404)
    if (!['paid', 'pending_payment'].includes(r.status)) return json({ error: 'Only a request that has not been picked up can be switched.' }, 400)
    if (r.courier_id === courier_id) return json({ error: 'That courier is already selected.' }, 400)

    const { data: open } = await admin.from('courier_jobs').select('id').eq('request_id', r.id).in('status', ['assigned', 'en_route', 'picked_up']).limit(1)
    if (open && open.length > 0) return json({ error: 'A courier has already accepted this job. Cancel and refund it instead.' }, 400)

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })

    // The new courier must have finished Stripe setup
    const { data: np } = await admin.from('profiles').select('id, full_name, is_courier, stripe_account_id').eq('id', courier_id).maybeSingle()
    if (!np?.is_courier) return json({ error: 'That person is not a courier.' }, 400)
    if (!np.stripe_account_id) return json({ error: `${np.full_name || 'That courier'} has not finished Stripe setup yet, so a customer cannot pay them directly.` }, 400)
    const acct = await stripe.accounts.retrieve(np.stripe_account_id)
    if (!acct.charges_enabled) return json({ error: `${np.full_name || 'That courier'}’s Stripe account cannot take payments yet.` }, 400)

    // 1) Refund the existing payment (on whichever account took it), so a failed refund changes nothing
    let refunded = false
    if (r.status === 'paid') {
      const opts = r.stripe_account_id ? { stripeAccount: r.stripe_account_id } : undefined
      let pi: string | null = r.stripe_payment_intent_id
      if (!pi && r.stripe_checkout_session_id) {
        const s = await stripe.checkout.sessions.retrieve(r.stripe_checkout_session_id, undefined, opts)
        pi = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id ?? null
      }
      if (!pi) return json({ error: 'No Stripe payment found for this request. Refund it in Stripe first.' }, 400)
      try {
        await stripe.refunds.create(
          { payment_intent: pi, reason: 'requested_by_customer', ...(r.stripe_account_id ? { refund_application_fee: true } : {}) },
          { ...(opts ?? {}), idempotencyKey: `courier-switch-${r.id}-${r.stripe_checkout_session_id}` },
        )
        refunded = true
      } catch (err) {
        const msg = String(err instanceof Error ? err.message : err)
        if (/already been refunded|already refunded/i.test(msg)) refunded = true
        else return json({ error: `Stripe refund failed: ${msg}` }, 502)
      }
    } else if (r.stripe_checkout_session_id) {
      // Old unpaid link: expire it so it can't be paid by mistake
      try { await stripe.checkout.sessions.expire(r.stripe_checkout_session_id, undefined, r.stripe_account_id ? { stripeAccount: r.stripe_account_id } : undefined) } catch (_) { /* already expired */ }
    }

    // 2) New checkout on the new courier's account
    const { data: ps } = await admin.from('platform_settings').select('job_fee_cents').eq('id', 1).single()
    const fee = Math.min(ps?.job_fee_cents ?? 500, r.quote_cents)
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
    const stops = Array.isArray(r.stops) ? r.stops : []
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: r.contact_email,
      line_items: [{
        price_data: {
          currency: 'usd',
          unit_amount: r.quote_cents,
          product_data: { name: `Courier — ${r.distance_miles} mi${stops.length ? `, ${stops.length} extra stop${stops.length > 1 ? 's' : ''}` : ''}${r.rush ? ' (rush)' : ''}`, description: String(r.item_description ?? '').slice(0, 200) },
        },
        quantity: 1,
      }, ...((r.tip_cents ?? 0) > 0 ? [{
        price_data: { currency: 'usd', unit_amount: r.tip_cents, product_data: { name: 'Tip for your courier (100% goes to them)' } },
        quantity: 1,
      }] : [])],
      metadata: { courier_request_id: r.id },
      ...(fee > 0 ? { payment_intent_data: { application_fee_amount: fee } } : {}),
      success_url: `${siteUrl}/track/${r.tracking_token}?paid=1`,
      cancel_url: `${siteUrl}/track/${r.tracking_token}`,
    }, { stripeAccount: np.stripe_account_id })

    // 3) Update the request and withdraw any open offers
    const now = new Date().toISOString()
    await admin.from('courier_requests').update({
      courier_id: np.id, stripe_account_id: np.stripe_account_id, application_fee_cents: fee,
      stripe_checkout_session_id: session.id, stripe_payment_intent_id: null,
      status: 'pending_payment', paid_at: null, updated_at: now,
    }).eq('id', r.id)
    await admin.from('courier_jobs').update({ status: 'cancelled' }).eq('request_id', r.id).in('status', ['offered', 'declined'])

    // 4) Tell the customer
    if (r.notify_email) {
      const price = `$${(r.quote_cents / 100).toFixed(2)}`
      await sendEmail(r.contact_email, 'Action needed — please complete your courier payment', `
        <h2 style="font-family:Georgia,serif;">Please complete your payment</h2>
        <p>Hi ${esc(String(r.contact_name).split(' ')[0])}, we've assigned a different courier to your delivery from ${esc(r.pickup_address)} to ${esc(r.dropoff_address)}.</p>
        ${refunded ? `<p>Your earlier payment of <strong>${price}</strong> has been refunded in full. It usually appears within 5–10 business days.</p>` : ''}
        <p>To confirm your booking, please pay <strong>${price}</strong> again with this secure link. Your booking is not confirmed until you do.</p>
        <p><a href="${session.url}" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Complete payment</a></p>
        <p style="font-size:12px;color:#57616F;">Your tracking page: <a href="${siteUrl}/track/${r.tracking_token}">${siteUrl}/track/${r.tracking_token}</a></p>`)
    }
    return json({ ok: true, refunded, pay_url: session.url })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
