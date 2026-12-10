// supabase/functions/courier-cancel/index.ts
//
// JWT verification ON (admins only, checked below). Cancels a courier request,
// refunds the card payment through Stripe if one was taken, cancels any open
// courier job, and emails the customer.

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
    const authHeader = req.headers.get('Authorization') ?? ''
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: userData } = await admin.auth.getUser(authHeader.replace('Bearer ', ''))
    const user = userData?.user
    if (!user) return json({ error: 'Not signed in.' }, 401)
    const { data: profile } = await admin.from('profiles').select('is_admin').eq('id', user.id).maybeSingle()
    if (!profile?.is_admin) return json({ error: 'Only admins can cancel and refund courier requests.' }, 403)

    const { request_id, reason, refund } = await req.json()
    if (!request_id) return json({ error: 'Missing request.' }, 400)

    const { data: r } = await admin.from('courier_requests').select('*').eq('id', request_id).maybeSingle()
    if (!r) return json({ error: 'Request not found.' }, 404)
    if (r.status === 'cancelled') return json({ error: 'Already cancelled.' }, 400)
    if (r.status === 'completed') return json({ error: 'A delivered request can’t be cancelled.' }, 400)

    // Refund first, so a failed refund leaves the request untouched.
    let refunded = false
    const wasPaid = r.status !== 'pending_payment'
    if (wasPaid && refund !== false) {
      const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
      let pi: string | null = r.stripe_payment_intent_id
      if (!pi && r.stripe_checkout_session_id) {
        const session = await stripe.checkout.sessions.retrieve(r.stripe_checkout_session_id, undefined, r.stripe_account_id ? { stripeAccount: r.stripe_account_id } : undefined)
        pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? null
      }
      if (!pi) return json({ error: 'No Stripe payment found for this request. Refund it in the Stripe dashboard, then cancel here with “no refund”.' }, 400)
      try {
        await stripe.refunds.create({ payment_intent: pi, reason: 'requested_by_customer', ...(r.stripe_account_id ? { refund_application_fee: true } : {}) }, { ...(r.stripe_account_id ? { stripeAccount: r.stripe_account_id } : {}), idempotencyKey: `courier-refund-${r.id}` })
        refunded = true
      } catch (err) {
        const msg = String(err instanceof Error ? err.message : err)
        // Already refunded in Stripe: treat as refunded and carry on
        if (/already been refunded|already refunded/i.test(msg)) refunded = true
        else return json({ error: `Stripe refund failed: ${msg}` }, 502)
      }
    }

    const now = new Date().toISOString()
    await admin
      .from('courier_requests')
      .update({
        status: 'cancelled', cancelled_at: now, updated_at: now,
        cancel_reason: String(reason ?? '').trim().slice(0, 300) || null,
        ...(refunded ? { refunded_at: now } : {}),
      })
      .eq('id', r.id)
    await admin.from('courier_jobs').update({ status: 'cancelled' }).eq('request_id', r.id).neq('status', 'completed')

    if (r.notify_email) {
      const price = `$${(r.quote_cents / 100).toFixed(2)}`
      await sendEmail(r.contact_email, 'Your courier request was cancelled', `
        <h2 style="font-family:Georgia,serif;">Courier request cancelled</h2>
        <p>Hi ${esc(r.contact_name.split(' ')[0])}, your courier request from ${esc(r.pickup_address)} to ${esc(r.dropoff_address)} has been cancelled.</p>
        ${refunded ? `<p>We’ve refunded <strong>${price}</strong> to your card. It usually appears within 5–10 business days.</p>` : wasPaid ? '' : '<p>You were not charged.</p>'}
        <p>Questions? Just reply to this email.</p>`)
    }
    return json({ ok: true, refunded })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
