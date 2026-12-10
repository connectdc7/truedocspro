// supabase/functions/ron-request-create/index.ts
//
// Public (JWT verification OFF). Verifies Turnstile, re-checks that the chosen
// time is still open, prices the booking on the server (the browser's price is
// never trusted), holds the slot, and returns a Stripe Checkout URL.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const clip = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

const whenText = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
  }) + ' ET'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const b = await req.json()
    const contact_name = clip(b.contact_name, 120)
    const contact_email = clip(b.contact_email, 200).toLowerCase()
    const contact_phone = clip(b.contact_phone, 40)
    const document_description = clip(b.document_description, 500)
    const notes = clip(b.notes, 1000)
    const signer_count = Math.min(Math.max(parseInt(b.signer_count, 10) || 1, 1), 10)
    const slotMs = Date.parse(String(b.slot_start ?? ''))

    if (!contact_name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact_email) || !document_description || Number.isNaN(slotMs)) {
      return json({ error: 'Please fill in your name, email, the document, and choose a time.' }, 400)
    }
    if (b.agree !== true) return json({ error: 'Please confirm the requirements to continue.' }, 400)
    const slot_start = new Date(slotMs).toISOString()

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
    const { data: s } = await admin.from('ron_settings').select('*').eq('id', 1).single()
    const { data: p } = await admin.from('ron_profile').select('commission_expires').eq('id', 1).single()
    const today = new Date().toISOString().slice(0, 10)
    if (!s || !s.accepting_bookings || !s.easylink_api_key || (p?.commission_expires && p.commission_expires < today)) {
      return json({ error: 'Online notary bookings are not open right now.' }, 400)
    }
    if (s.notary_fee_cents > s.max_notary_fee_cents) {
      return json({ error: 'Online notary bookings are temporarily unavailable. Please contact us.' }, 400)
    }
    const amount = s.notary_fee_cents + s.service_fee_cents
    if (amount < 50) return json({ error: 'Pricing is not set up yet.' }, 400)

    // Release holds that were never paid
    await admin
      .from('ron_requests')
      .update({ status: 'expired', updated_at: new Date().toISOString() })
      .eq('status', 'pending_payment')
      .lt('created_at', new Date(Date.now() - 35 * 60 * 1000).toISOString())

    // The time must still be open
    const { data: open } = await admin.rpc('ron_open_slots')
    const stillOpen = (open ?? []).some((r: { slot_start: string }) => new Date(r.slot_start).getTime() === slotMs)
    if (!stillOpen) return json({ error: 'That time is no longer available. Please choose another.' }, 409)

    // Pay the online notary directly when they've finished Stripe setup (True Doc Pros keeps a flat fee)
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
    let providerAcct: string | null = null
    try {
      const { data: rp } = await admin.from('ron_profile').select('notary_user_id').eq('id', 1).single()
      if (rp?.notary_user_id) {
        const { data: np } = await admin.from('profiles').select('stripe_account_id, stripe_payouts_enabled').eq('id', rp.notary_user_id).single()
        if (np?.stripe_account_id && np.stripe_payouts_enabled) {
          const acct = await stripe.accounts.retrieve(np.stripe_account_id)
          if (acct.charges_enabled) providerAcct = np.stripe_account_id
        }
      }
    } catch (_) { /* fall back to platform-collected */ }
    const { data: ps } = await admin.from('platform_settings').select('job_fee_cents').eq('id', 1).single()
    const fee = providerAcct ? Math.min(ps?.job_fee_cents ?? 500, amount) : 0

    const { data: row, error: insErr } = await admin
      .from('ron_requests')
      .insert({
        contact_name, contact_email, contact_phone: contact_phone || null,
        document_description, signer_count, notes: notes || null,
        slot_start, slot_minutes: s.slot_minutes,
        notary_fee_cents: s.notary_fee_cents, service_fee_cents: s.service_fee_cents, amount_cents: amount,
        stripe_account_id: providerAcct, application_fee_cents: providerAcct ? fee : null,
      })
      .select('id, tracking_token')
      .single()
    if (insErr || !row) {
      if (insErr?.code === '23505') return json({ error: 'That time was just booked. Please choose another.' }, 409)
      return json({ error: `Could not save your booking: ${insErr?.message}` }, 500)
    }

    const siteUrl = Deno.env.get('SITE_URL') || req.headers.get('origin') || 'https://truedocpros.com'
    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        payment_method_types: ['card'],
        customer_email: contact_email,
        expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
        line_items: [{
          price_data: {
            currency: 'usd',
            unit_amount: amount,
            product_data: {
              name: 'Online notarization',
              description: `${whenText(slot_start)} · ${document_description.slice(0, 120)}`,
            },
          },
          quantity: 1,
        }],
        metadata: { ron_request_id: row.id },
        ...(providerAcct && fee > 0 ? { payment_intent_data: { application_fee_amount: fee } } : {}),
        success_url: `${siteUrl}/ron/${row.tracking_token}?paid=1`,
        cancel_url: `${siteUrl}/online-notary?cancelled=1`,
      }, providerAcct ? { stripeAccount: providerAcct } : undefined)
      await admin.from('ron_requests').update({ stripe_checkout_session_id: session.id }).eq('id', row.id)
      return json({ url: session.url, tracking_token: row.tracking_token })
    } catch (err) {
      // Free the slot if we couldn't start payment
      await admin.from('ron_requests').update({ status: 'cancelled', cancel_reason: 'Payment could not be started', cancelled_at: new Date().toISOString() }).eq('id', row.id)
      return json({ error: `Could not start payment: ${err instanceof Error ? err.message : err}` }, 500)
    }
  } catch (err) {
    return json({ error: String(err instanceof Error ? err.message : err) }, 500)
  }
})
