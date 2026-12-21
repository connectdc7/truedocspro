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

// Shown in the customer emails so they can always find the order again (also searchable at /order-status with their email)
const numberLine = (n: unknown) => (n ? `<p><strong>Order number:</strong> ${esc(n)}<br/><span style="font-size:12px;color:#57616F;">Keep this number. You can look up your order any time at truedocpros.com/order-status with this number and your email.</span></p>` : '')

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
      ${numberLine(r.order_number)}
      ${when ? `<p><strong>Pickup time:</strong> ${esc(when)}</p>` : ''}
      <p><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/>${stopsLine(r)}<strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
      <p>We'll email you as your courier is assigned, picks up, and delivers.</p>
      <p><a href="${link}" style="background:#9A6B0F;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Track your package</a></p>`)
  }
  await sendEmail(Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com', `New paid courier request${r.order_number ? ' ' + r.order_number : ''} — ${price}${when ? ' — ' + when : ''}`, `
    <h2 style="font-family:Georgia,serif;">New courier request${r.order_number ? ' ' + esc(r.order_number) : ''}</h2>
    <p>${esc(r.contact_name)} (${esc(r.contact_email)}${r.contact_phone ? ', ' + esc(r.contact_phone) : ''}) — ${price}${r.rush ? ' — RUSH' : ''}</p>
    ${when ? `<p><strong>Pickup time:</strong> ${esc(when)}</p>` : ''}
    <p><strong>Item:</strong> ${esc(r.item_description)}<br/><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/>${stopsLine(r)}<strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
    ${r.courier_id ? '<p>A courier was picked when the customer paid. Open the dispatch board to approve the pick or switch courier.</p>' : ''}
    <p><a href="${siteUrl}/staff/courier-requests">Open the dispatch board</a></p>`)
}

const stopsLine = (r: any) => (Array.isArray(r.stops) ? r.stops.map((s: any, i: number) => `<strong>Stop ${i + 1}:</strong> ${esc(s.address)}<br/>`).join('') : '')

// If the business has exactly one courier, a paid request is offered to them
// automatically. With several couriers it stays on the board for manual dispatch.
async function autoOfferCourier(admin: any, id: string) {
  const { data: r } = await admin.from('courier_requests').select('*').eq('id', id).maybeSingle()
  if (!r || r.status !== 'paid') return
  const { data: existing } = await admin.from('courier_jobs').select('id').eq('request_id', id).in('status', ['offered', 'assigned', 'en_route', 'picked_up']).limit(1)
  if (existing && existing.length > 0) return
  let c: { id: string; full_name: string | null } | null = null
  if (r.courier_id) {
    // A courier was picked when the customer paid (the money went to them). Offer only if you've
    // turned on automatic offers; otherwise it waits for your approval on the dispatch board.
    const { data: ps } = await admin.from('platform_settings').select('auto_offer').eq('id', 1).single()
    if (!ps?.auto_offer) return
    const { data: cp } = await admin.from('profiles').select('id, full_name').eq('id', r.courier_id).single()
    c = cp
  } else {
    const { data: couriers } = await admin.from('profiles').select('id, full_name').eq('is_courier', true)
    if (!couriers || couriers.length !== 1) return
    c = couriers[0]
  }
  if (!c) return
  const { error } = await admin.from('courier_jobs').insert({
    request_id: id,
    courier_id: c.id,
    job_type: 'courier_run',
    location_name: r.contact_name,
    address: r.pickup_address,
    contact_name: r.contact_name,
    contact_phone: r.contact_phone,
    dropoff_address: r.dropoff_address,
    stops: r.stops ?? [],
    dropoff_contact_name: r.dropoff_contact_name,
    dropoff_contact_phone: r.dropoff_contact_phone,
    instructions: [r.rush ? 'RUSH' : null, r.notes].filter(Boolean).join(' — ') || null,
    status: 'offered',
  })
  if (error) { console.error('auto offer failed', error.message); return }
  const { data: cu } = await admin.auth.admin.getUserById(c.id)
  const to = cu?.user?.email
  if (!to) return
  const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
  const when = whenText(r)
  await sendEmail(to, 'New courier job offer', `
    <h2 style="font-family:Georgia,serif;">New job offer</h2>
    <p>Hi ${esc((c.full_name || '').split(' ')[0] || 'there')}, a new courier job just came in. Open your courier page to accept or decline it.</p>
    ${when ? `<p><strong>Pickup time:</strong> ${esc(when)}${r.rush ? ' — RUSH' : ''}</p>` : ''}
    <p><strong>Pickup:</strong> ${esc(r.pickup_address)}<br/>${stopsLine(r)}<strong>Drop-off:</strong> ${esc(r.dropoff_address)}</p>
    <p><a href="${siteUrl}/courier" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">View the offer</a></p>`)
}

// ---- Online notary booking emails ----
const ronWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
  }) + ' ET'

// Sends the booking confirmation to the customer and an alert to the notary and you,
// exactly once (whichever function flips confirmation_sent first does the sending).
async function sendRonBookingEmails(admin: any, id: string) {
  const { data: r } = await admin.from('ron_requests').select('*').eq('id', id).maybeSingle()
  if (!r || r.status !== 'booked' || r.confirmation_sent) return
  const { data: claimed } = await admin
    .from('ron_requests').update({ confirmation_sent: true }).eq('id', r.id).eq('confirmation_sent', false).select('id')
  if (!claimed || claimed.length === 0) return
  const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
  const link = `${siteUrl}/ron/${r.tracking_token}`
  const price = `$${(r.amount_cents / 100).toFixed(2)}`
  const when = ronWhen(r.slot_start)

  await sendEmail(r.contact_email, `Your online notary appointment — ${when}`, `
    <h2 style="font-family:Georgia,serif;">You're booked</h2>
    <p>Hi ${esc(r.contact_name.split(' ')[0])}, we received your payment of <strong>${price}</strong>.</p>
    ${numberLine(r.order_number)}
    <p><strong>Appointment:</strong> ${esc(when)}<br/><strong>Document:</strong> ${esc(r.document_description)}</p>
    <p>At your appointment time, open your private page and click <strong>Start your notarization</strong>. Have ready:</p>
    <ul style="line-height:1.7;"><li>A valid government-issued photo ID for every signer</li><li>A computer or phone with a camera, microphone and internet</li><li>Your document as a PDF or clear photo</li></ul>
    <p><a href="${link}" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Open my appointment</a></p>
    <p style="font-size:12px;color:#57616F;">Do not sign the document ahead of time. You will sign it during the video session.</p>`)

  const { data: notaries } = await admin.from('profiles').select('email').eq('is_notary', true)
  const to = new Set<string>([Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com'])
  for (const n of notaries ?? []) if (n.email) to.add(n.email)
  for (const addr of to) {
    await sendEmail(addr, `New online notary booking${r.order_number ? ' ' + r.order_number : ''} — ${when}`, `
      <h2 style="font-family:Georgia,serif;">New online notary booking${r.order_number ? ' ' + esc(r.order_number) : ''}</h2>
      <p><strong>${esc(when)}</strong> · ${price} · ${r.signer_count} signer${r.signer_count === 1 ? '' : 's'}</p>
      <p>${esc(r.contact_name)} (${esc(r.contact_email)}${r.contact_phone ? ', ' + esc(r.contact_phone) : ''})<br/><strong>Document:</strong> ${esc(r.document_description)}${r.notes ? '<br/><strong>Notes:</strong> ' + esc(r.notes) : ''}</p>
      <p><a href="${siteUrl}/notary" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Open the notary dashboard</a></p>`)
  }
}

Deno.serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature')
  const body = await req.text()

  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
    apiVersion: '2024-06-20',
  })

  // Payments made on a courier's or notary's own account arrive through a separate "Connect"
  // endpoint with its own signing secret; platform payments use the original one.
  const secrets = [Deno.env.get('STRIPE_WEBHOOK_SECRET'), Deno.env.get('STRIPE_CONNECT_WEBHOOK_SECRET')].filter(Boolean) as string[]
  let event: Stripe.Event | null = null
  let lastErr: unknown = null
  for (const secret of secrets) {
    try {
      event = await stripe.webhooks.constructEventAsync(body, signature!, secret)
      break
    } catch (err) { lastErr = err }
  }
  if (!event) return new Response(`Webhook signature verification failed: ${lastErr}`, { status: 400 })

  // Money-problem alerts for the owner (rows in admin_alerts; emailed within a minute and shown at /staff/alerts).
  // Safe to enable more events in Stripe: anything not listed here is simply acknowledged.
  if (['charge.dispute.created', 'charge.dispute.closed', 'payment_intent.payment_failed', 'payout.failed'].includes(event.type)) {
    try {
      const alertDb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      const { data: seen } = await alertDb.from('admin_alerts').select('id').eq('meta->>stripe_event', event.id).limit(1)
      if (!seen || seen.length === 0) {
        const o = event.data.object as any
        const usd = (c: number, cur?: string) => '$' + ((c || 0) / 100).toFixed(2) + (cur && cur !== 'usd' ? ' ' + String(cur).toUpperCase() : '')
        const where = event.account ? ' (on a courier or notary account)' : ''
        let title = ''
        let body = ''
        let link = 'https://dashboard.stripe.com'
        if (event.type === 'charge.dispute.created') {
          title = `Stripe dispute opened: ${usd(o.amount, o.currency)}${where}`
          body = `Reason: ${String(o.reason || 'unknown').replace(/_/g, ' ')}. Send your evidence in Stripe before the deadline or the money goes back to the customer.`
          link = `https://dashboard.stripe.com/disputes/${o.id}`
        } else if (event.type === 'charge.dispute.closed') {
          title = `Stripe dispute ${o.status === 'won' ? 'won' : o.status === 'lost' ? 'lost' : 'closed'}: ${usd(o.amount, o.currency)}${where}`
          body = `Final status: ${String(o.status || '').replace(/_/g, ' ')}.`
          link = `https://dashboard.stripe.com/disputes/${o.id}`
        } else if (event.type === 'payment_intent.payment_failed') {
          title = `Card payment failed: ${usd(o.amount, o.currency)}${where}`
          body = String(o.last_payment_error?.message || 'The card was declined.').slice(0, 300)
          link = `https://dashboard.stripe.com/payments/${o.id}`
        } else {
          title = `A payout to a courier or notary failed: ${usd(o.amount, o.currency)}`
          body = String(o.failure_message || o.failure_code || 'Their bank rejected it. They need to check their bank details in Stripe.').slice(0, 300)
          link = 'https://dashboard.stripe.com/connect/accounts/overview'
        }
        await alertDb.from('admin_alerts').insert({ kind: 'stripe', title, body, link, meta: { stripe_event: event.id } })
      }
    } catch (e) { console.error('stripe alert failed', e) }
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
        .update({ payment_status: 'paid', paid_at: new Date().toISOString() })
        .in('id', orderIds)
        .eq('stripe_checkout_session_id', session.id)
        .neq('payment_status', 'paid')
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
      try { await autoOfferCourier(supabaseAdmin, courierRequestId) } catch (e) { console.error('courier auto-offer failed', e) }
    }

    const ronRequestId = session.metadata?.ron_request_id
    if (ronRequestId) {
      const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
      const { error: ronErr } = await supabaseAdmin
        .from('ron_requests')
        .update({
          status: 'booked',
          paid_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...(pi ? { stripe_payment_intent_id: pi } : {}),
        })
        .eq('id', ronRequestId)
        .in('status', ['pending_payment', 'expired'])
      if (ronErr) {
        // Paid, but the time slot was taken meanwhile: tell you so you can refund or rebook
        console.error('ron booking conflict', ronErr)
        await sendEmail(Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com', 'ACTION NEEDED: paid online notary booking conflict', `
          <h2 style="font-family:Georgia,serif;">Booking conflict</h2>
          <p>A customer paid for an online notary appointment, but the time slot was already taken. Please refund or reschedule them.</p>
          <p>Booking id: ${esc(ronRequestId)}<br/>Stripe session: ${esc(session.id)}</p>`)
      } else {
        try { await sendRonBookingEmails(supabaseAdmin, ronRequestId) } catch (e) { console.error('ron email failed', e) }
      }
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

