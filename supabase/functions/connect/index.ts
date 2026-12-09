// supabase/functions/connect/index.ts
//
// JWT verification ON. Stripe Connect for couriers and online notaries:
//   onboard   — creates the provider's Stripe Express account (once) and returns the
//               Stripe-hosted onboarding link. Bank details are entered on Stripe, never here.
//   status    — refreshes the provider's account status from Stripe, then pays out any
//               finished jobs that were waiting for the account to be ready.
//   dashboard — returns a one-time link to the provider's Stripe Express dashboard.
//   payout    — (re)tries the payout for one finished job: { kind: 'courier'|'ron', id }.
//
// A payout is a Stripe transfer of (what the customer paid − the flat per-job portal fee,
// platform_settings.job_fee_cents) to the provider, linked to the customer's original charge.

import { createClient } from 'jsr:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@17'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// deno-lint-ignore no-explicit-any
type Admin = any

async function refreshAccount(admin: Admin, stripe: Stripe, profile: { id: string; stripe_account_id: string | null }) {
  if (!profile.stripe_account_id) return { ready: false, details: false, due: [] as string[] }
  const acct = await stripe.accounts.retrieve(profile.stripe_account_id)
  const ready = acct.capabilities?.transfers === 'active' && Boolean(acct.payouts_enabled)
  await admin.from('profiles').update({ stripe_payouts_enabled: ready, stripe_details_submitted: Boolean(acct.details_submitted) }).eq('id', profile.id)
  return { ready, details: Boolean(acct.details_submitted), due: acct.requirements?.currently_due ?? [] }
}

async function chargeIdFor(stripe: Stripe, r: { stripe_payment_intent_id?: string | null; stripe_checkout_session_id?: string | null }) {
  let pi = r.stripe_payment_intent_id ?? null
  if (!pi && r.stripe_checkout_session_id) {
    const s = await stripe.checkout.sessions.retrieve(r.stripe_checkout_session_id)
    pi = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id ?? null
  }
  if (!pi) throw new Error('No payment found for this job')
  const p = await stripe.paymentIntents.retrieve(pi)
  const ch = typeof p.latest_charge === 'string' ? p.latest_charge : p.latest_charge?.id
  if (!ch) throw new Error('No charge found for this job')
  return ch
}

// Pays one finished job. Safe to call repeatedly: the row is claimed first and the
// Stripe transfer uses an idempotency key, so a job can never be paid twice.
async function payoutOne(admin: Admin, stripe: Stripe, kind: 'courier' | 'ron', id: string, fee: number) {
  const table = kind === 'courier' ? 'courier_requests' : 'ron_requests'
  const { data: claimed } = await admin
    .from(table)
    .update({ payout_status: 'processing', payout_error: null })
    .eq('id', id)
    .or('payout_status.is.null,payout_status.eq.awaiting_account,payout_status.eq.failed')
    .select('*')
  if (!claimed || claimed.length === 0) return { skipped: 'already handled' }
  const r = claimed[0]
  const release = (patch: Record<string, unknown>) => admin.from(table).update(patch).eq('id', id)

  try {
    let userId: string | null = null
    let gross = 0
    let platformKeeps = 0 // service fee the business already keeps on top of the flat fee
    if (kind === 'courier') {
      if (!r.paid_at || r.refunded_at || r.status === 'cancelled') { await release({ payout_status: null }); return { skipped: 'not payable' } }
      const { data: job } = await admin.from('courier_jobs').select('courier_id').eq('request_id', id).eq('status', 'completed').limit(1).maybeSingle()
      if (!job) { await release({ payout_status: null }); return { skipped: 'not completed' } }
      userId = job.courier_id
      gross = r.quote_cents
    } else {
      if (r.status !== 'completed' || !r.paid_at || r.refunded_at) { await release({ payout_status: null }); return { skipped: 'not payable' } }
      userId = r.notary_user_id
      if (!userId) {
        const { data: rp } = await admin.from('ron_profile').select('notary_user_id').eq('id', 1).single()
        userId = rp?.notary_user_id ?? null
      }
      platformKeeps = r.service_fee_cents ?? 0
      gross = r.amount_cents
    }
    if (!userId) { await release({ payout_status: 'awaiting_account', payout_error: 'No provider assigned' }); return { skipped: 'no provider' } }

    const { data: prof } = await admin.from('profiles').select('id, stripe_account_id').eq('id', userId).single()
    const state = await refreshAccount(admin, stripe, prof)
    if (!prof?.stripe_account_id || !state.ready) {
      await release({ payout_status: 'awaiting_account', ...(kind === 'courier' ? { payout_user_id: userId } : { notary_user_id: userId }) })
      return { skipped: 'provider payouts not set up' }
    }

    const amount = Math.max(gross - platformKeeps - fee, 0)
    if (amount <= 0) { await release({ payout_status: 'paid', payout_cents: 0, platform_fee_cents: gross, paid_out_at: new Date().toISOString() }); return { paid: 0 } }

    const charge = await chargeIdFor(stripe, r)
    const transfer = await stripe.transfers.create(
      {
        amount,
        currency: 'usd',
        destination: prof.stripe_account_id,
        source_transaction: charge,
        transfer_group: `${kind}_${id}`,
        description: kind === 'courier' ? 'True Doc Pros courier job' : 'True Doc Pros online notary session',
        metadata: { kind, id },
      },
      { idempotencyKey: `payout-${kind}-${id}` },
    )
    await release({
      payout_status: 'paid',
      payout_cents: amount,
      platform_fee_cents: fee,
      payout_transfer_id: transfer.id,
      paid_out_at: new Date().toISOString(),
      payout_error: null,
      ...(kind === 'courier' ? { payout_user_id: userId } : { notary_user_id: userId }),
    })
    return { paid: amount }
  } catch (err) {
    const msg = String(err instanceof Error ? err.message : err).slice(0, 300)
    await release({ payout_status: 'failed', payout_error: msg })
    return { error: msg }
  }
}

// Pays every finished job that is still waiting for this provider.
async function sweep(admin: Admin, stripe: Stripe, userId: string, fee: number) {
  const out: unknown[] = []
  const { data: jobs } = await admin.from('courier_jobs').select('request_id').eq('courier_id', userId).eq('status', 'completed').not('request_id', 'is', null).limit(50)
  const ids = [...new Set((jobs ?? []).map((j: { request_id: string }) => j.request_id))]
  if (ids.length) {
    const { data: due } = await admin.from('courier_requests').select('id').in('id', ids).or('payout_status.is.null,payout_status.eq.awaiting_account,payout_status.eq.failed')
    for (const r of due ?? []) out.push(await payoutOne(admin, stripe, 'courier', r.id, fee))
  }
  const { data: rp } = await admin.from('ron_profile').select('notary_user_id').eq('id', 1).single()
  let q = admin.from('ron_requests').select('id').eq('status', 'completed').or('payout_status.is.null,payout_status.eq.awaiting_account,payout_status.eq.failed').limit(50)
  q = rp?.notary_user_id === userId ? q.or(`notary_user_id.eq.${userId},notary_user_id.is.null`) : q.eq('notary_user_id', userId)
  const { data: rons } = await q
  for (const r of rons ?? []) out.push(await payoutOne(admin, stripe, 'ron', r.id, fee))
  return out
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { action, kind, id } = await req.json()

    const supabaseUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: userData, error: userError } = await supabaseUser.auth.getUser()
    if (userError || !userData?.user) return json({ error: 'Not authenticated' }, 401)

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: me } = await admin
      .from('profiles').select('id, email, full_name, is_admin, is_courier, is_notary, stripe_account_id').eq('id', userData.user.id).single()
    if (!me) return json({ error: 'Profile not found' }, 404)
    const isProvider = me.is_courier || me.is_notary

    const { data: ps } = await admin.from('platform_settings').select('job_fee_cents').eq('id', 1).single()
    const fee = ps?.job_fee_cents ?? 500
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-06-20' })
    const siteUrl = Deno.env.get('SITE_URL') || 'https://truedocpros.com'
    const home = me.is_courier ? '/courier' : '/notary'

    if (action === 'onboard') {
      if (!isProvider) return json({ error: 'Payouts are for couriers and notaries.' }, 403)
      let accountId = me.stripe_account_id as string | null
      if (!accountId) {
        const acct = await stripe.accounts.create({
          type: 'express',
          country: 'US',
          email: me.email ?? undefined,
          business_type: 'individual',
          capabilities: { transfers: { requested: true } },
          business_profile: { product_description: me.is_courier ? 'Courier services' : 'Notary services', url: siteUrl },
          metadata: { profile_id: me.id },
        })
        accountId = acct.id
        await admin.from('profiles').update({ stripe_account_id: accountId }).eq('id', me.id)
      }
      const link = await stripe.accountLinks.create({
        account: accountId,
        type: 'account_onboarding',
        refresh_url: `${siteUrl}${home}?payouts=refresh`,
        return_url: `${siteUrl}${home}?payouts=done`,
      })
      return json({ url: link.url })
    }

    if (action === 'status') {
      if (!isProvider) return json({ connected: false })
      const state = await refreshAccount(admin, stripe, me)
      let paid = 0
      if (state.ready) {
        const results = await sweep(admin, stripe, me.id, fee)
        paid = results.filter((x) => (x as { paid?: number }).paid !== undefined).length
      }
      return json({ connected: Boolean(me.stripe_account_id), ready: state.ready, details_submitted: state.details, requirements_due: state.due.length, fee_cents: fee, paid_now: paid })
    }

    if (action === 'dashboard') {
      if (!me.stripe_account_id) return json({ error: 'Set up payouts first.' }, 400)
      const link = await stripe.accounts.createLoginLink(me.stripe_account_id)
      return json({ url: link.url })
    }

    if (action === 'payout') {
      if (!['courier', 'ron'].includes(kind) || !id) return json({ error: 'kind and id are required' }, 400)
      // Only the admin or the provider who did the job may trigger it
      if (!me.is_admin) {
        if (kind === 'courier') {
          const { data: j } = await admin.from('courier_jobs').select('id').eq('request_id', id).eq('courier_id', me.id).eq('status', 'completed').limit(1)
          if (!j || j.length === 0) return json({ error: 'Not allowed' }, 403)
        } else if (!me.is_notary) return json({ error: 'Not allowed' }, 403)
      }
      return json(await payoutOne(admin, stripe, kind, id, fee))
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    const msg = String(err instanceof Error ? err.message : err)
    // Most likely cause: Connect is not switched on in the Stripe account yet
    const notEnabled = /connect/i.test(msg) && /(sign ?up|enable|platform)/i.test(msg)
    return json({ error: notEnabled ? 'Payout setup is not available yet. Please contact True Doc Pros.' : msg, setup_unavailable: notEnabled }, 500)
  }
})
