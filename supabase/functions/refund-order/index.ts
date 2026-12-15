// supabase/functions/refund-order/index.ts
//
// Admin only. Refunds all or part of a document order.
// - Paid online by card (Stripe): creates a real Stripe refund on the platform account.
// - Paid offline (cash, check, Zelle...): nothing is sent anywhere; the refund is only recorded, and staff return the money themselves.
// Records the amount on the order, writes an activity note, and can email the client.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
const money = (c: number) => `$${(c / 100).toFixed(2)}`
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { order_id, amount_cents, reason, email_client } = await req.json()
    if (!order_id) return reply(400, { error: 'order_id is required' })

    const supabaseUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: userData, error: userError } = await supabaseUser.auth.getUser()
    if (userError || !userData?.user) return reply(401, { error: 'Not authenticated' })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: caller } = await admin.from('profiles').select('is_admin, full_name, email').eq('id', userData.user.id).single()
    if (!caller?.is_admin) return reply(403, { error: 'Only an admin can issue refunds' })

    const { data: order } = await admin
      .from('orders')
      .select('id, document_name, order_number, amount_cents, payment_status, payment_method, stripe_checkout_session_id, refunded_cents, profiles ( email, full_name )')
      .eq('id', order_id)
      .single()
    if (!order) return reply(404, { error: 'Order not found' })
    if (order.payment_status !== 'paid') return reply(400, { error: 'This order has not been paid, so there is nothing to refund' })

    const paid = order.amount_cents ?? 0
    const already = order.refunded_cents ?? 0
    const remaining = paid - already
    if (remaining <= 0) return reply(400, { error: 'This order has already been fully refunded' })

    const amount = amount_cents === undefined || amount_cents === null || amount_cents === '' ? remaining : Math.round(Number(amount_cents))
    if (!Number.isFinite(amount) || amount < 1) return reply(400, { error: 'Enter a refund amount greater than zero' })
    if (amount > remaining) return reply(400, { error: `The most that can still be refunded is ${money(remaining)}` })

    const why = String(reason ?? '').trim().slice(0, 300)
    const online = !order.payment_method && !!order.stripe_checkout_session_id
    let how = ''

    if (online) {
      const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
      const session = await stripe.checkout.sessions.retrieve(order.stripe_checkout_session_id!)
      const pi = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id
      if (!pi) return reply(400, { error: 'No card payment was found for this order in Stripe. If it was paid another way, record it as an offline payment first.' })
      try {
        await stripe.refunds.create({
          payment_intent: pi,
          amount,
          metadata: { order_id: order.id, order_number: order.order_number ?? '', refunded_by: userData.user.id },
        }, { idempotencyKey: `refund-${order.id}-${already}-${amount}` })
      } catch (e) {
        return reply(502, { error: `Stripe could not refund this: ${(e as Error).message}` })
      }
      how = 'to the original card through Stripe'
    } else {
      how = `recorded only. Paid by ${order.payment_method ? String(order.payment_method).replace('_', ' ') : 'another method'}, so return the money yourself`
    }

    const { error: upErr } = await admin
      .from('orders')
      .update({ refunded_cents: already + amount, refunded_at: new Date().toISOString() })
      .eq('id', order.id)
    if (upErr) return reply(500, { error: `The refund went through, but saving it failed: ${upErr.message}. Do not refund again; tell the owner.` })

    await admin.from('order_notes').insert({
      order_id: order.id,
      kind: 'event',
      author_id: userData.user.id,
      author_name: caller.full_name || caller.email || 'Admin',
      body: `Refunded ${money(amount)} (${how})${why ? `. Reason: ${why}` : ''}`,
    })

    let emailed = false
    const clientEmail = (order as any).profiles?.email
    const resendKey = Deno.env.get('RESEND_API_KEY')
    if (email_client && clientEmail && resendKey) {
      const first = (order as any).profiles?.full_name?.split(' ')[0] || 'there'
      const html = `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #0F1B33;">
          <h2 style="font-family: Georgia, serif;">Your refund is on its way</h2>
          <p>Hi ${esc(first)},</p>
          <p>We refunded <strong>${money(amount)}</strong> for <strong>${esc(order.document_name || 'your order')}</strong> (order ${esc(order.order_number || '')}).</p>
          ${online ? '<p>It goes back to the card you paid with. Your bank usually shows it within 5 to 10 business days.</p>' : '<p>We will return it to you the same way you paid.</p>'}
          ${why ? `<p>Note: ${esc(why)}</p>` : ''}
          <p style="margin-top:24px;font-size:12px;color:#57616F;">— True Doc Pros</p>
        </div>`
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: Deno.env.get('RESEND_FROM_EMAIL') || 'True Doc Pros <onboarding@resend.dev>',
          to: clientEmail,
          subject: `Refund issued — ${order.order_number || order.document_name}`,
          html,
        }),
      })
      emailed = r.ok
    }

    return reply(200, { ok: true, refunded_cents: already + amount, amount_cents: amount, online, emailed })
  } catch (err) {
    return reply(500, { error: String(err) })
  }
})
