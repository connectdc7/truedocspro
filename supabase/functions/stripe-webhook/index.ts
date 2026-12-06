// supabase/functions/stripe-webhook/index.ts
//
// Stripe calls this automatically whenever a payment completes.
// It verifies the request really came from Stripe, then marks the
// matching order as paid. This is the only trustworthy place payment
// status gets set — never set from the browser.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'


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
      <p><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/><strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
      <p>We'll email you as your courier is assigned, picks up, and delivers.</p>
      <p><a href="${link}" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Track your package</a></p>`)
  }
  await sendEmail(Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com', `New paid courier request — ${price}${when ? ' — ' + when : ''}`, `
    <h2 style="font-family:Georgia,serif;">New courier request</h2>
    <p>${esc(r.contact_name)} (${esc(r.contact_email)}${r.contact_phone ? ', ' + esc(r.contact_phone) : ''}) — ${price}${r.rush ? ' — RUSH' : ''}</p>
    ${when ? `<p><strong>Pickup time:</strong> ${esc(when)}</p>` : ''}
    <p><strong>Item:</strong> ${esc(r.item_description)}<br/><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/><strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
    <p><a href="${siteUrl}/staff/courier-requests">Assign a courier</a></p>`)
}

Deno.serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature')
  const body = await req.text()

  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
    apiVersion: '2024-06-20',
  })

  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature!,
      Deno.env.get('STRIPE_WEBHOOK_SECRET')!
    )
  } catch (err) {
    return new Response(`Webhook signature verification failed: ${err}`, { status: 400 })
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session
    const orderIds = (session.metadata?.order_ids ?? session.metadata?.order_id ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const feeIds = (session.metadata?.fee_ids ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    if (orderIds.length > 0) {
      await supabaseAdmin
        .from('orders')
        .update({ payment_status: 'paid' })
        .in('id', orderIds)
        .eq('stripe_checkout_session_id', session.id)
    }

    const courierRequestId = session.metadata?.courier_request_id
    if (courierRequestId) {
      const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
      await supabaseAdmin
        .from('courier_requests')
        .update({
          status: 'paid',
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...(pi ? { stripe_payment_intent_id: pi } : {}),
        })
        .eq('id', courierRequestId)
        .eq('status', 'pending_payment')
      // Email the customer and you right away, even if they close the tab after paying
      try { await sendBookingEmails(supabaseAdmin, courierRequestId) } catch (e) { console.error('courier email failed', e) }
    }

    if (feeIds.length > 0) {
      await supabaseAdmin
        .from('order_fees')
        .update({ paid: true })
        .in('id', feeIds)
        .eq('stripe_checkout_session_id', session.id)
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
