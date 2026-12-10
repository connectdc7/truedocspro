// supabase/functions/ron-track/index.ts
//
// Public (JWT verification OFF). The customer's private token is the only key.
// Returns a safe view of the booking. The EasyLink details are only returned
// to a paid, booked customer during their appointment window (10 minutes
// before until 2 hours after), so the link can't be shared around.
// If the customer returns from Stripe before the webhook fires, this also
// confirms payment directly with Stripe.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// ---- Online notary emails (shared by ron-track and stripe-webhook) ----
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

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
    <p><strong>Appointment:</strong> ${esc(when)}<br/><strong>Document:</strong> ${esc(r.document_description)}</p>
    <p>At your appointment time, open your private page and click <strong>Start your notarization</strong>. Have ready:</p>
    <ul style="line-height:1.7;"><li>A valid government-issued photo ID for every signer</li><li>A computer or phone with a camera, microphone and internet</li><li>Your document as a PDF or clear photo</li></ul>
    <p><a href="${link}" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Open my appointment</a></p>
    <p style="font-size:12px;color:#57616F;">Do not sign the document ahead of time. You will sign it during the video session.</p>`)

  const { data: notaries } = await admin.from('profiles').select('email').eq('is_notary', true)
  const to = new Set<string>([Deno.env.get('ADMIN_NOTIFY_EMAIL') || 'info@truedocpros.com'])
  for (const n of notaries ?? []) if (n.email) to.add(n.email)
  for (const addr of to) {
    await sendEmail(addr, `New online notary booking — ${when}`, `
      <h2 style="font-family:Georgia,serif;">New online notary booking</h2>
      <p><strong>${esc(when)}</strong> · ${price} · ${r.signer_count} signer${r.signer_count === 1 ? '' : 's'}</p>
      <p>${esc(r.contact_name)} (${esc(r.contact_email)}${r.contact_phone ? ', ' + esc(r.contact_phone) : ''})<br/><strong>Document:</strong> ${esc(r.document_description)}${r.notes ? '<br/><strong>Notes:</strong> ' + esc(r.notes) : ''}</p>
      <p><a href="${siteUrl}/notary" style="background:#0B2E6B;color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;">Open the notary dashboard</a></p>`)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const { token } = await req.json()
    if (!token || typeof token !== 'string' || token.length < 16) return json({ error: 'Appointment link not found.' }, 404)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    let { data: r } = await admin.from('ron_requests').select('*').eq('tracking_token', token).maybeSingle()
    if (!r) return json({ error: 'Appointment link not found.' }, 404)

    // Confirm payment with Stripe if the webhook hasn't yet
    if ((r.status === 'pending_payment' || r.status === 'expired') && r.stripe_checkout_session_id) {
      try {
        const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
        const session = await stripe.checkout.sessions.retrieve(r.stripe_checkout_session_id, undefined, r.stripe_account_id ? { stripeAccount: r.stripe_account_id } : undefined)
        if (session.payment_status === 'paid') {
          const { error } = await admin
            .from('ron_requests')
            .update({
              status: 'booked',
              paid_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...(typeof session.payment_intent === 'string' ? { stripe_payment_intent_id: session.payment_intent } : {}),
            })
            .eq('id', r.id)
            .in('status', ['pending_payment', 'expired'])
          if (!error) r = { ...r, status: 'booked', paid_at: new Date().toISOString() }
        }
      } catch (_) { /* leave as is */ }
    }

    if (r.status === 'booked') {
      try { await sendRonBookingEmails(admin, r.id) } catch (_) { /* ignore */ }
    }

    const now = Date.now()
    const slotMs = new Date(r.slot_start).getTime()
    const buttonOpen = r.status === 'booked' && now >= slotMs - 10 * 60 * 1000 && now <= slotMs + 2 * 60 * 60 * 1000

    let easylink: { href: string; api_key: string; host: string } | null = null
    if (buttonOpen) {
      const { data: s } = await admin.from('ron_settings').select('easylink_href, easylink_api_key, easylink_host').eq('id', 1).single()
      if (s?.easylink_api_key) easylink = { href: s.easylink_href, api_key: s.easylink_api_key, host: s.easylink_host }
    }
    const { data: p } = await admin.from('ron_profile').select('display_name').eq('id', 1).single()

    return json({
      request: {
        first_name: r.contact_name.split(' ')[0],
        document_description: r.document_description,
        signer_count: r.signer_count,
        slot_start: r.slot_start,
        slot_minutes: r.slot_minutes,
        amount_cents: r.amount_cents,
        status: r.status,
        paid_at: r.paid_at,
        completed_at: r.completed_at,
        cancelled_at: r.cancelled_at,
        refunded: Boolean(r.refunded_at),
        created_at: r.created_at,
      },
      notary_name: p?.display_name ?? null,
      button_open: buttonOpen,
      opens_at: new Date(slotMs - 10 * 60 * 1000).toISOString(),
      easylink,
    })
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
