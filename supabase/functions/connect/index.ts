// supabase/functions/connect/index.ts
//
// JWT verification ON. Lets a courier or online notary connect their OWN Stripe
// account (a "Standard" connected account: their own business, their own Stripe
// Dashboard, their own bank details). Customers then pay them directly and True Doc
// Pros keeps only a flat platform fee (platform_settings.job_fee_cents).
//   onboard   — creates the Stripe account (once) and returns Stripe's hosted setup link.
//               Bank and identity details are entered on Stripe, never on this site.
//   status    — refreshes whether the account can accept payments.
//   dashboard — where the provider manages their payments and payouts.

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
  if (!profile.stripe_account_id) return { ready: false, details: false, due: 0 }
  const acct = await stripe.accounts.retrieve(profile.stripe_account_id)
  const ready = Boolean(acct.charges_enabled && acct.details_submitted)
  await admin.from('profiles').update({ stripe_payouts_enabled: ready, stripe_details_submitted: Boolean(acct.details_submitted) }).eq('id', profile.id)
  return { ready, details: Boolean(acct.details_submitted), due: acct.requirements?.currently_due?.length ?? 0 }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  try {
    const { action } = await req.json()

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
      if (!isProvider) return json({ error: 'Payments setup is for couriers and notaries.' }, 403)
      let accountId = me.stripe_account_id as string | null
      if (!accountId) {
        const acct = await stripe.accounts.create({
          type: 'standard',
          country: 'US',
          email: me.email ?? undefined,
          business_profile: { product_description: me.is_courier ? 'Courier services' : 'Notary services' },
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
      return json({ connected: Boolean(me.stripe_account_id), ready: state.ready, details_submitted: state.details, requirements_due: state.due, fee_cents: fee })
    }

    if (action === 'dashboard') {
      return json({ url: 'https://dashboard.stripe.com/' })
    }

    return json({ error: 'Unknown action' }, 400)
  } catch (err) {
    const msg = String(err instanceof Error ? err.message : err)
    console.error('connect failed:', msg)
    const notEnabled = /connect/i.test(msg) && /(sign ?up|enable|platform)/i.test(msg)
    // Returned with status 200 so the portal can show the real reason instead of a generic error
    return json({ error: notEnabled ? 'Payment setup is not available yet. Please contact True Doc Pros. (' + msg + ')' : msg, setup_unavailable: notEnabled })
  }
})
