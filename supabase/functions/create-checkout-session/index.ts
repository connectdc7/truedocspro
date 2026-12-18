// supabase/functions/create-checkout-session/index.ts
//
// Called by the website right after a client submits a document.
// Verifies the order belongs to the logged-in client, then creates a
// Stripe Checkout session for the correct amount and returns its URL.
// If the orders carry a promo code, it is checked again here (never trusted from the browser) and
// takes a percentage or fixed amount off the SERVICE fee of each document. Embassy and Secretary of State fees are never discounted.
//
// Staff can also call it with { staff_link: true } to get a payment link for a client's order
// (only for orders that staff member is allowed to see). The link is returned to staff to send to the client.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const PRICE_CENTS: Record<string, number> = {
  notary: 3000,
  apostille: 17500,
  embassy: 25000,
}

// Each additional document of the same service in the same submission (apostille: $175 first, $75 each extra).
// A document counts as additional when the same client already submitted the same service within the previous 10 minutes.
const EXTRA_PRICE_CENTS: Record<string, number> = {
  apostille: 7500,
}
const BATCH_WINDOW_MS = 10 * 60 * 1000

// Notarizing a digitally signed document as a true copy (half the online notary fee)
const NOTARY_COPY_CENTS = 1500

const EXPEDITE_SURCHARGE_CENTS: Record<string, number> = {
  notary: 1500,
  apostille: 4000,
  embassy: 7500,
}

const MIN_CHARGE_CENTS = 50

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const bad = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { order_id, order_ids, success_url, cancel_url, staff_link } = await req.json()
    const ids = order_ids && Array.isArray(order_ids) ? order_ids : order_id ? [order_id] : []
    if (ids.length === 0) return bad(400, 'order_id or order_ids is required')

    // Identify the caller from their auth token
    const authHeader = req.headers.get('Authorization') ?? ''
    const supabaseUser = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )
    const { data: userData, error: userError } = await supabaseUser.auth.getUser()
    if (userError || !userData?.user) return bad(401, 'Not authenticated')

    // Use the service role to look up (and later update) the order,
    // bypassing RLS, but only ever for a row that belongs to this user (or, for staff links, that staff can see).
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'

    let orders: any[] | null = null
    let ownerId = userData.user.id
    let ownerEmail = userData.user.email
    let isStaffLink = false

    if (staff_link === true) {
      const { data: caller } = await supabaseAdmin.from('profiles').select('is_staff, is_admin').eq('id', userData.user.id).single()
      if (!caller?.is_staff && !caller?.is_admin) return bad(403, 'Staff access required')
      // The caller's own permissions decide which orders they can see (admins: all, staff: assigned ones)
      const { data: visible } = await supabaseUser.from('orders').select('id').in('id', ids)
      if (!visible || visible.length !== ids.length) return bad(404, 'One or more orders not found')
      const { data: rows } = await supabaseAdmin.from('orders').select('*').in('id', ids)
      orders = rows
      if (!orders || orders.length !== ids.length) return bad(404, 'One or more orders not found')
      ownerId = orders[0].user_id
      if (orders.some((o) => o.user_id !== ownerId)) return bad(400, 'Orders must belong to the same client')
      const { data: owner } = await supabaseAdmin.from('profiles').select('email').eq('id', ownerId).single()
      ownerEmail = owner?.email
      isStaffLink = true
    } else {
      const { data: rows, error: orderError } = await supabaseAdmin
        .from('orders')
        .select('*')
        .in('id', ids)
        .eq('user_id', userData.user.id)
      if (orderError || !rows || rows.length !== ids.length) return bad(404, 'One or more orders not found')
      orders = rows
    }

    if (orders!.some((o) => o.payment_status === 'paid')) return bad(400, 'One or more orders are already paid')

    // ---- Promo code (checked again here; the browser is never trusted) ----
    // The shared rule lives in the database (promo_lookup): active, not expired, applies to document orders,
    // one use per customer email across documents, courier and online notary, and the customer limit.
    const requested = String(orders!.find((o) => o.promo_code)?.promo_code ?? '').trim().toUpperCase()
    let promo: { code: string; percent_off: number | null; amount_off_cents: number | null } | null = null
    if (requested) {
      const { data: chk } = await supabaseAdmin.rpc('promo_lookup', { p_code: requested, p_email: ownerEmail ?? '', p_scope: 'document' })
      if (!chk?.valid) {
        // Take the code off so the customer is never charged a price they did not expect
        await supabaseAdmin.from('orders').update({ promo_code: null, discount_cents: 0 }).in('id', ids)
        return bad(400, `${chk?.error || 'That promo code is no longer valid.'} It was removed from the order, so please check the full price and try again.`)
      }
      promo = { code: requested, percent_off: chk.percent_off, amount_off_cents: chk.amount_off_cents }
    }

    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
      apiVersion: '2024-06-20',
    })

    // Position of each order within its submission (0 = first document)
    const positions = new Map<string, number>()
    for (const order of orders!) {
      let index = 0
      if (EXTRA_PRICE_CENTS[order.service] != null) {
        const created = new Date(order.created_at).getTime()
        const { data: siblings } = await supabaseAdmin
          .from('orders')
          .select('id, created_at')
          .eq('user_id', order.user_id)
          .eq('service', order.service)
          .gte('created_at', new Date(created - BATCH_WINDOW_MS).toISOString())
          .lte('created_at', new Date(created + 1000).toISOString())
        index = (siblings ?? []).filter((o: any) => o.id !== order.id && (o.created_at < order.created_at || (o.created_at === order.created_at && o.id < order.id))).length
      }
      positions.set(order.id, index)
    }

    const lineItems = orders!.map((order) => {
      const position = positions.get(order.id) ?? 0
      const baseAmount = position > 0 && EXTRA_PRICE_CENTS[order.service] != null
        ? EXTRA_PRICE_CENTS[order.service]
        : (PRICE_CENTS[order.service] ?? 0)
      const surcharge = order.is_expedited ? (EXPEDITE_SURCHARGE_CENTS[order.service] ?? 0) : 0
      const embassyFee = order.embassy_fee_cents ?? 0
      const sosFee = order.sos_fee_cents ?? 0
      const copyFee = order.notary_copy ? NOTARY_COPY_CENTS : 0
      const serviceFee = baseAmount + surcharge + copyFee
      const fullAmount = serviceFee + embassyFee + sosFee

      let discount = 0
      if (promo && serviceFee > 0) {
        discount = promo.percent_off
          ? Math.floor((serviceFee * promo.percent_off) / 100)
          : Math.min(promo.amount_off_cents ?? 0, serviceFee)
        discount = Math.max(0, Math.min(discount, fullAmount - MIN_CHARGE_CENTS))
      }
      const amount = fullAmount - discount

      const serviceLabel = order.service.charAt(0).toUpperCase() + order.service.slice(1)
      const productName = (order.is_expedited
        ? `${serviceLabel} (Expedited) — ${order.document_name}`
        : `${serviceLabel} — ${order.document_name}`) + (copyFee ? ' + notarized true copy' : '') + (discount ? ` (promo ${promo!.code})` : '')
      return { order, amount, fullAmount, discount, baseAmount, lineItem: {
        price_data: {
          currency: 'usd',
          unit_amount: amount,
          product_data: { name: productName },
        },
        quantity: 1,
      }}
    })

    if (lineItems.some((li) => li.fullAmount <= 0)) return bad(400, 'Unknown service or price')

    const primaryOrder = orders![0]
    const trackUrl = primaryOrder.track_token ? `${siteUrl}/order-status/${primaryOrder.track_token}` : `${siteUrl}/order-status`

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: ownerEmail,
      line_items: lineItems.map((li) => li.lineItem),
      metadata: { order_ids: ids.join(',') },
      success_url: isStaffLink ? trackUrl : (success_url || `${req.headers.get('origin')}/portal/orders/${primaryOrder.id}?payment=success`),
      cancel_url: isStaffLink ? trackUrl : (cancel_url || `${req.headers.get('origin')}/portal/orders/${primaryOrder.id}?payment=cancelled`),
    })

    for (const { order, amount, discount, baseAmount } of lineItems) {
      const { error: updateError } = await supabaseAdmin
        .from('orders')
        .update({
          amount_cents: amount,
          service_fee_cents: baseAmount,
          discount_cents: discount,
          promo_code: promo ? promo.code : null,
          stripe_checkout_session_id: session.id,
        })
        .eq('id', order.id)

      if (updateError) return bad(500, `Could not save order: ${updateError.message}`)
    }

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    return bad(500, String(err))
  }
})

